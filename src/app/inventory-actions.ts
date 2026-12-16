"use server";

/**
 * عملیات سروری MyGarage — اسناد مالی و انبار
 * فاکتورهای خرید (با پیوست تصویر/PDF)، نهایی‌سازی و اتصال هوشمند به موجودی انبار،
 * دفتر تاریخچه حرکات موجودی و ورود دستی قطعات.
 * قوانین انبار:
 *  - خروج قطعه فقط با فاکتور فروش (لحظه تحویل در پذیرش) — این فایل خروج دستی ندارد
 *  - فاکتور خرید پیش‌نویس روی موجودی اثری ندارد؛ با نهایی‌شدن، موجودی بالا می‌رود
 *  - اصلاح/لغو فاکتورها موجودی را با ردیف‌های REVERSE اصلاح می‌کند و تاریخچه حفظ می‌شود
 */

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { parseAmount } from "@/lib/jalali";
import {
  applyPurchaseMovements,
  reversePurchaseMovements,
  resyncPurchaseMovements,
} from "@/lib/inventory";
import type { StockMovementDTO } from "@/lib/types";

export type ActionResult = { ok: boolean; message?: string };

function refresh() {
  revalidatePath("/");
}

async function requireGarageUser() {
  const user = await getSessionUser();
  if (!user || !user.garageId) return null;
  return user;
}

function optionalString(value: unknown, maxLen = 300): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  return v.slice(0, maxLen);
}

function amountFrom(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  if (typeof value === "string") return parseAmount(value);
  return null;
}

type PurchaseItemInputAction = {
  partId?: string | null;
  title: string;
  quantity: number;
  unitPrice: number | string;
};

/** پاک‌سازی و اعتبارسنجی اقلام فاکتور خرید */
async function normalizePurchaseItems(garageId: string, items: PurchaseItemInputAction[]) {
  const clean: { partId: string | null; title: string; quantity: number; unitPrice: number }[] = [];
  for (const it of Array.isArray(items) ? items : []) {
    const title = optionalString(it.title, 120);
    if (!title) return { error: "عنوان قطعه در اقلام خرید را کامل وارد کنید." };
    const qty = Number(it.quantity);
    if (!Number.isFinite(qty) || qty < 1) return { error: `تعداد «${title}» باید حداقل ۱ باشد.` };
    const price = amountFrom(it.unitPrice);
    if (price === null) return { error: `قیمت واحد «${title}» معتبر نیست.` };
    let partId: string | null = null;
    if (it.partId) {
      const part = await db.part.findFirst({ where: { id: it.partId, garageId } });
      partId = part ? part.id : null;
    }
    clean.push({ partId, title, quantity: Math.round(qty), unitPrice: price });
  }
  if (clean.length === 0) return { error: "حداقل یک قلم خرید اضافه کنید." };
  return { items: clean };
}

// ---------- فاکتور خرید ----------

export async function createPurchaseInvoice(input: {
  vendorName: string;
  vendorPhone?: string;
  paymentStatus?: string;
  note?: string;
  items: PurchaseItemInputAction[];
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const vendorName = optionalString(input.vendorName, 80);
    if (!vendorName) return { ok: false, message: "نام فروشنده را وارد کنید." };
    const norm = await normalizePurchaseItems(user.garageId, input.items);
    if ("error" in norm) return { ok: false, message: norm.error };
    const total = norm.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    await db.purchaseInvoice.create({
      data: {
        garageId: user.garageId,
        vendorName,
        vendorPhone: optionalString(input.vendorPhone, 20),
        status: "DRAFT",
        total,
        paymentStatus: input.paymentStatus === "PAID" ? "PAID" : "UNPAID",
        note: optionalString(input.note, 300),
        items: {
          create: norm.items.map((i) => ({
            partId: i.partId,
            title: i.title,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            totalPrice: i.quantity * i.unitPrice,
          })),
        },
      },
    });
    refresh();
    return { ok: true, message: "فاکتور خرید به‌صورت پیش‌نویس ثبت شد (تا نهایی‌سازی روی موجودی اثری ندارد)." };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت فاکتور خرید: " + String(error) };
  }
}

export async function updatePurchaseInvoice(input: {
  id: string;
  vendorName: string;
  vendorPhone?: string;
  paymentStatus?: string;
  note?: string;
  items: PurchaseItemInputAction[];
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id: input.id }, include: { items: true } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "فاکتور خرید پیدا نشد." };
    if (invoice.status === "CANCELLED") return { ok: false, message: "فاکتور لغو‌شده قابل ویرایش نیست." };
    const vendorName = optionalString(input.vendorName, 80);
    if (!vendorName) return { ok: false, message: "نام فروشنده را وارد کنید." };
    const norm = await normalizePurchaseItems(user.garageId, input.items);
    if ("error" in norm) return { ok: false, message: norm.error };
    const total = norm.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);

    await db.$transaction([
      db.purchaseItem.deleteMany({ where: { invoiceId: invoice.id } }),
      db.purchaseInvoice.update({
        where: { id: invoice.id },
        data: {
          vendorName,
          vendorPhone: optionalString(input.vendorPhone, 20),
          paymentStatus: input.paymentStatus === "PAID" ? "PAID" : "UNPAID",
          note: optionalString(input.note, 300),
          total,
          items: {
            create: norm.items.map((i) => ({
              partId: i.partId,
              title: i.title,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              totalPrice: i.quantity * i.unitPrice,
            })),
          },
        },
      }),
    ]);
    // اگر فاکتور نهایی بوده، موجودی با ردیف‌های برگشتی/جدید اصلاح می‌شود و تاریخچه حفظ می‌ماند
    if (invoice.status === "FINALIZED") {
      await resyncPurchaseMovements(
        user.garageId,
        invoice.id,
        norm.items.map((i) => ({ partId: i.partId, title: i.title, quantity: i.quantity, unitPrice: i.unitPrice }))
      );
    }
    refresh();
    return {
      ok: true,
      message: invoice.status === "FINALIZED" ? "فاکتور ویرایش شد و موجودی انبار هم اصلاح شد." : "فاکتور خرید ویرایش شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش فاکتور خرید: " + String(error) };
  }
}

/** نهایی‌سازی فاکتور خرید — همین لحظه موجودی قطعات بالا می‌رود */
export async function finalizePurchaseInvoice(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id }, include: { items: true } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "فاکتور خرید پیدا نشد." };
    if (invoice.status !== "DRAFT") return { ok: false, message: "فقط فاکتور پیش‌نویس قابل نهایی‌سازی است." };
    await db.purchaseInvoice.update({
      where: { id: invoice.id },
      data: { status: "FINALIZED", finalizedAt: new Date() },
    });
    await applyPurchaseMovements(
      user.garageId,
      invoice.id,
      invoice.items.map((i) => ({ partId: i.partId, title: i.title, quantity: i.quantity, unitPrice: i.unitPrice }))
    );
    refresh();
    return { ok: true, message: "فاکتور نهایی شد و موجودی انبار به‌روزرسانی شد." };
  } catch (error) {
    return { ok: false, message: "خطا در نهایی‌سازی فاکتور: " + String(error) };
  }
}

/** لغو فاکتور خرید — اگر نهایی شده باشد، ورود موجودی‌اش برمی‌گردد */
export async function cancelPurchaseInvoice(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "فاکتور خرید پیدا نشد." };
    if (invoice.status === "CANCELLED") return { ok: false, message: "این فاکتور قبلاً لغو شده است." };
    if (invoice.status === "FINALIZED") {
      await reversePurchaseMovements(invoice.id);
    }
    await db.purchaseInvoice.update({ where: { id: invoice.id }, data: { status: "CANCELLED" } });
    refresh();
    return {
      ok: true,
      message: invoice.status === "FINALIZED" ? "فاکتور لغو شد و موجودی انبار اصلاح شد." : "فاکتور پیش‌نویس لغو شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در لغو فاکتور: " + String(error) };
  }
}

export async function deletePurchaseInvoice(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "فاکتور خرید پیدا نشد." };
    if (invoice.status === "FINALIZED") {
      return { ok: false, message: "فاکتور نهایی را اول لغو کنید، بعد حذف کنید." };
    }
    await db.purchaseInvoice.delete({ where: { id: invoice.id } });
    refresh();
    return { ok: true, message: "فاکتور خرید حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف فاکتور: " + String(error) };
  }
}

// ---------- پیوست فاکتور خرید (تصویر یا PDF) ----------

export async function uploadPurchaseFiles(
  invoiceId: string,
  items: { name: string; size: number; data: string; mime?: string }[]
): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "فاکتور خرید پیدا نشد." };
    const list = Array.isArray(items) ? items.slice(0, 10) : [];
    if (list.length === 0) return { ok: false, message: "فایلی برای بارگذاری ارسال نشد." };
    const data = list.map((f) => {
      const mime = optionalString(f.mime, 60) ?? "application/pdf";
      return {
        invoiceId: invoice.id,
        fileName: optionalString(f.name, 120) ?? "file",
        size: Math.max(Math.round(Number(f.size) || 0), 0),
        mime,
        data: String(f.data ?? ""),
      };
    });
    await db.purchaseFile.createMany({ data });
    refresh();
    return { ok: true, message: `${data.length.toLocaleString("fa-IR")} فایل ضمیمه شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در بارگذاری پیوست: " + String(error) };
  }
}

export async function deletePurchaseFile(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const file = await db.purchaseFile.findUnique({ where: { id } });
    if (!file) return { ok: false, message: "فایل پیدا نشد." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id: file.invoiceId } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    await db.purchaseFile.delete({ where: { id: file.id } });
    refresh();
    return { ok: true, message: "پیوست حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف پیوست: " + String(error) };
  }
}

export async function getPurchaseFileData(
  id: string
): Promise<ActionResult & { data?: string; fileName?: string; mime?: string }> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const file = await db.purchaseFile.findUnique({ where: { id } });
    if (!file) return { ok: false, message: "فایل پیدا نشد." };
    const invoice = await db.purchaseInvoice.findUnique({ where: { id: file.invoiceId } });
    if (!invoice || invoice.garageId !== user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    return { ok: true, data: file.data, fileName: file.fileName, mime: file.mime };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت فایل: " + String(error) };
  }
}

// ---------- موجودی انبار ----------

/** ورود دستی قطعه به انبار (خریدهای قدیمی، هدیه، شمارش فیزیکی به بالا) */
export async function manualStockIn(input: {
  partId: string;
  qty: number | string;
  note?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const part = await db.part.findUnique({ where: { id: input.partId } });
    if (!part || part.garageId !== user.garageId) return { ok: false, message: "قطعه پیدا نشد." };
    if (part.kind !== "PART") return { ok: false, message: "خدمات موجودی انبار ندارند." };
    const qty = amountFrom(input.qty);
    if (qty === null || qty <= 0) return { ok: false, message: "تعداد ورود را درست وارد کنید." };
    await db.$transaction([
      db.stockMovement.create({
        data: {
          garageId: user.garageId,
          partId: part.id,
          kind: "MANUAL_IN",
          qty,
          refType: "manual",
          note: optionalString(input.note, 120) ?? "ورود دستی به انبار",
        },
      }),
      db.part.update({ where: { id: part.id }, data: { stock: { increment: qty } } }),
    ]);
    refresh();
    return { ok: true, message: `${qty.toLocaleString("fa-IR")} عدد «${part.title}» به انبار اضافه شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت ورود: " + String(error) };
  }
}

/** تنظیم موجودی قطعه با شمارش فیزیکی — دلتا در دفتر حرکات ثبت می‌شود */
export async function setStockByCount(input: {
  partId: string;
  counted: number | string;
  note?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const part = await db.part.findUnique({ where: { id: input.partId } });
    if (!part || part.garageId !== user.garageId) return { ok: false, message: "قطعه پیدا نشد." };
    if (part.kind !== "PART") return { ok: false, message: "خدمات موجودی انبار ندارند." };
    const counted = Number(input.counted);
    if (!Number.isFinite(counted) || counted < 0) return { ok: false, message: "عدد شمارش معتبر نیست." };
    const target = Math.round(counted);
    const delta = target - part.stock;
    if (delta === 0) return { ok: true, message: "موجودی ثبت‌شده با شمارش یکسان بود." };
    await db.$transaction([
      db.stockMovement.create({
        data: {
          garageId: user.garageId,
          partId: part.id,
          kind: "INIT",
          qty: delta, // علامت‌دار: مثبت = اضافه، منفی = کسر اصلاحی
          refType: "manual",
          note: optionalString(input.note, 120) ?? `تنظیم با شمارش فیزیکی (${target})`,
        },
      }),
      db.part.update({ where: { id: part.id }, data: { stock: target } }),
    ]);
    refresh();
    return {
      ok: true,
      message:
        delta > 0
          ? `موجودی «${part.title}» ${delta.toLocaleString("fa-IR")} عدد اضافه شد.`
          : `موجودی «${part.title}» ${Math.abs(delta).toLocaleString("fa-IR")} عدد کم شد (اصلاح شمارش).`,
    };
  } catch (error) {
    return { ok: false, message: "خطا در تنظیم موجودی: " + String(error) };
  }
}

/** تاریخچه حرکات انبار یک قطعه */
export async function listStockMovements(partId: string): Promise<
  ActionResult & { movements?: StockMovementDTO[] }
> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const part = await db.part.findUnique({ where: { id: partId } });
    if (!part || part.garageId !== user.garageId) return { ok: false, message: "قطعه پیدا نشد." };
    const rows = await db.stockMovement.findMany({
      where: { partId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const movements: StockMovementDTO[] = rows.map((m) => ({
      id: m.id,
      kind: m.kind,
      qty: m.qty,
      delta:
        m.kind === "INIT"
          ? m.qty
          : ["MANUAL_IN", "PURCHASE", "SALE_REVERSE"].includes(m.kind)
            ? Math.abs(m.qty)
            : -Math.abs(m.qty),
      refType: m.refType,
      refId: m.refId,
      note: m.note,
      createdAt: m.createdAt.toISOString(),
    }));
    return { ok: true, movements };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت تاریخچه: " + String(error) };
  }
}
