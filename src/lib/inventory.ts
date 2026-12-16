// هستهٔ محاسبات انبار MyGarage — فقط سمت سرور
// قوانین:
//  - خروج قطعه از انبار فقط با «فاکتور فروش» (لحظهٔ تحویل خودرو در پذیرش)
//  - ورود قطعه با «فاکتور خرید نهایی‌شده» یا ثبت دستی ورود (INIT / MANUAL_IN)
//  - پیش‌نویس‌ها روی موجودی اثری ندارند
//  - اصلاح/لغو اسناد، موجودی را با ردیف‌های REVERSE اصلاح می‌کند و تاریخچه حفظ می‌شود

import { db } from "@/lib/db";

export type SaleItemInput = {
  id: string;
  itemType: string;
  title: string;
  quantity: number;
  unitPrice: number;
  partId?: string | null;
};

export type PurchaseItemInput = {
  id?: string;
  partId?: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
};

const MOVEMENT_KINDS = {
  INIT: 0, // مقدار خودش علامت‌دار ذخیره می‌شود (اصلاح رو به پایین هم ممکن است)
  MANUAL_IN: 1,
  PURCHASE: 1,
  PURCHASE_REVERSE: -1,
  SALE: -1,
  SALE_REVERSE: 1,
} as const;

/** اثر یک نوع حرکت روی موجودی (علامت‌دار) */
export function movementDelta(kind: string, qty: number): number {
  if (kind === "INIT") return qty; // تنظیم موجودی: مثبت یا منفی
  const sign = (MOVEMENT_KINDS as Record<string, number | undefined>)[kind] ?? 0;
  return sign * Math.abs(qty);
}

/** یافتن یا ساختن قطعه برای یک قلم فاکتور — بر اساس partId یا تطبیق دقیق عنوان */
export async function resolveOrCreatePart(
  garageId: string,
  item: { title: string; unitPrice: number; partId?: string | null; kind?: string }
) {
  if (item.partId) {
    const byId = await db.part.findFirst({ where: { id: item.partId, garageId } });
    if (byId) return byId;
  }
  const title = item.title.trim();
  if (!title) return null;
  const candidates = await db.part.findMany({
    where: { garageId, title: { in: [title, title.toLowerCase(), title.toUpperCase()] } },
    take: 5,
  });
  const byTitle = candidates.find((p) => p.title.trim().toLowerCase() === title.toLowerCase());
  if (byTitle) return byTitle;
  // ساخت قطعه جدید در انبار (فقط برای اقلام PART)
  if (item.kind && item.kind !== "PART") return null;
  return db.part.create({
    data: {
      garageId,
      title,
      kind: "PART",
      unitPrice: item.unitPrice || 0,
      stock: 0,
    },
  });
}

/** ثبت خروج قطعات فاکتور فروش — فقط هنگام تحویل خودرو صدا زده می‌شود */
export async function applySaleMovements(garageId: string, intakeId: string, items: SaleItemInput[]) {
  for (const it of items) {
    if (it.itemType !== "PART") continue;
    const part = await resolveOrCreatePart(garageId, {
      title: it.title,
      unitPrice: it.unitPrice,
      partId: it.partId,
      kind: "PART",
    });
    if (!part) continue;
    const qty = Math.abs(Math.round(it.quantity));
    if (qty <= 0) continue;
    await db.$transaction([
      db.stockMovement.create({
        data: {
          garageId,
          partId: part.id,
          kind: "SALE",
          qty,
          refType: "intake",
          refId: intakeId,
          note: "خروج با فاکتور فروش",
        },
      }),
      db.part.update({ where: { id: part.id }, data: { stock: { decrement: qty } } }),
    ]);
  }
}

/** بازگرداندن موجودی فروش یک پذیرش (اصلاح/لغو فاکتور فروش) — تاریخچه با ردیف SALE_REVERSE حفظ می‌شود */
export async function reverseSaleMovements(intakeId: string) {
  const rows = await db.stockMovement.findMany({ where: { refType: "intake", refId: intakeId, kind: "SALE" } });
  for (const mv of rows) {
    await db.$transaction([
      db.stockMovement.create({
        data: {
          garageId: mv.garageId,
          partId: mv.partId,
          kind: "SALE_REVERSE",
          qty: mv.qty,
          refType: "intake",
          refId: intakeId,
          note: "برگشت خروج فاکتور فروش",
        },
      }),
      db.part.update({ where: { id: mv.partId }, data: { stock: { increment: mv.qty } } }),
    ]);
  }
}

/** همگام‌سازی موجودی یک پذیرش تحویل‌شده با وضعیت فعلی اقلامش (پس از ویرایش/حذف قلم) */
export async function resyncSaleMovements(intake: { id: string; garageId: string }) {
  await reverseSaleMovements(intake.id);
  const fresh = await db.invoiceItem.findMany({ where: { intakeId: intake.id } });
  await applySaleMovements(
    intake.garageId,
    intake.id,
    fresh.map((it) => ({
      id: it.id,
      itemType: it.itemType,
      title: it.title,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      partId: it.partId,
    }))
  );
}

/** ثبت ورود قطعات فاکتور خرید نهایی‌شده */
export async function applyPurchaseMovements(garageId: string, invoiceId: string, items: PurchaseItemInput[]) {
  for (const it of items) {
    const title = it.title.trim();
    if (!title) continue;
    const qty = Math.abs(Math.round(it.quantity));
    if (qty <= 0) continue;
    const part = await resolveOrCreatePart(garageId, {
      title,
      unitPrice: it.unitPrice,
      partId: it.partId,
      kind: "PART",
    });
    if (!part) continue;
    await db.$transaction([
      db.stockMovement.create({
        data: {
          garageId,
          partId: part.id,
          kind: "PURCHASE",
          qty,
          refType: "purchase",
          refId: invoiceId,
          note: "ورود با فاکتور خرید",
        },
      }),
      db.part.update({
        where: { id: part.id },
        data: {
          stock: { increment: qty },
          // آخرین قیمت خرید قطعه به‌روزرسانی می‌شود
          ...(it.unitPrice > 0 ? { buyPrice: Math.round(it.unitPrice) } : {}),
        },
      }),
    ]);
  }
}

/** برگرداندن موجودی یک فاکتور خرید (لغو یا اصلاح نسخهٔ نهایی) */
export async function reversePurchaseMovements(invoiceId: string) {
  const rows = await db.stockMovement.findMany({ where: { refType: "purchase", refId: invoiceId, kind: "PURCHASE" } });
  for (const mv of rows) {
    await db.$transaction([
      db.stockMovement.create({
        data: {
          garageId: mv.garageId,
          partId: mv.partId,
          kind: "PURCHASE_REVERSE",
          qty: mv.qty,
          refType: "purchase",
          refId: invoiceId,
          note: "برگشت ورود فاکتور خرید",
        },
      }),
      db.part.update({ where: { id: mv.partId }, data: { stock: { decrement: mv.qty } } }),
    ]);
  }
}

/** همگام‌سازی موجودی یک فاکتور خرید نهایی‌شده پس از ویرایش اقلام */
export async function resyncPurchaseMovements(garageId: string, invoiceId: string, items: PurchaseItemInput[]) {
  await reversePurchaseMovements(invoiceId);
  await applyPurchaseMovements(garageId, invoiceId, items);
}
