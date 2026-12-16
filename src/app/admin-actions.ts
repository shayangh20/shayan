"use server";

/**
 * عملیات سروری MyGarage — بخش مدیریت کل (Super Admin)
 * تعمیرگاه‌ها، پلن‌های اشتراک، اشتراک‌ها و تمدید اشتراک
 */

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { parseAmount, jalaliToIso, isValidIsoDate } from "@/lib/jalali";
import { hashPassword } from "@/lib/password";

export type ActionResult = { ok: boolean; message?: string };

const SUB_STATUSES = ["active", "pending", "expired", "cancelled"];

function refresh() {
  revalidatePath("/");
}

async function requireSuperAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "SUPER_ADMIN") return null;
  return user;
}

function amountFrom(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  if (typeof value === "string") return parseAmount(value);
  return null;
}

/** درصد تخفیف معتبر: ۰ تا ۹۰ — خالی یعنی بدون تخفیف */
function discountFrom(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return 0;
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 && value <= 90 ? Math.round(value) : null;
  }
  const n = parseAmount(String(value));
  return n !== null && n >= 0 && n <= 90 ? Math.round(n) : null;
}

function optionalString(value: unknown, maxLen = 300): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  return v.slice(0, maxLen);
}

// ---------- تعمیرگاه‌ها ----------

export async function createGarage(input: {
  name: string;
  ownerName?: string;
  phone?: string;
  address?: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const name = optionalString(input.name, 120);
    if (!name) return { ok: false, message: "نام تعمیرگاه را وارد کنید." };
    await db.garage.create({
      data: {
        name,
        ownerName: optionalString(input.ownerName, 120),
        phone: optionalString(input.phone, 20),
        address: optionalString(input.address, 300),
      },
    });
    refresh();
    return { ok: true, message: "تعمیرگاه با موفقیت ایجاد شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ایجاد تعمیرگاه: " + String(error) };
  }
}

export async function updateGarage(input: {
  id: string;
  name: string;
  ownerName?: string;
  phone?: string;
  address?: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const existing = await db.garage.findUnique({ where: { id: input.id } });
    if (!existing) return { ok: false, message: "تعمیرگاه پیدا نشد." };
    const name = optionalString(input.name, 120);
    if (!name) return { ok: false, message: "نام تعمیرگاه را وارد کنید." };
    await db.garage.update({
      where: { id: input.id },
      data: {
        name,
        ownerName: optionalString(input.ownerName, 120),
        phone: optionalString(input.phone, 20),
        address: optionalString(input.address, 300),
      },
    });
    refresh();
    return { ok: true, message: "تغییرات تعمیرگاه ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش تعمیرگاه: " + String(error) };
  }
}

// ---------- پلن‌های اشتراک ----------

export async function createPlan(input: {
  title: string;
  durationMonths: number;
  price: number | string;
  discountPercent?: number | string;
  isActive: boolean;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const title = optionalString(input.title, 60);
    if (!title) return { ok: false, message: "عنوان پلن را وارد کنید." };
    const months = Number(input.durationMonths);
    if (!Number.isFinite(months) || months < 1 || months > 120) {
      return { ok: false, message: "مدت اشتراک باید بین ۱ تا ۱۲۰ ماه باشد." };
    }
    const price = amountFrom(input.price);
    if (price === null) return { ok: false, message: "قیمت معتبر نیست." };
    const discountPercent = discountFrom(input.discountPercent);
    if (discountPercent === null) return { ok: false, message: "درصد تخفیف معتبر نیست (۰ تا ۹۰)." };
    await db.subscriptionPlan.create({
      data: {
        title,
        durationMonths: Math.round(months),
        price,
        discountPercent,
        isActive: input.isActive,
      },
    });
    refresh();
    return { ok: true, message: "پلن جدید ایجاد شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ایجاد پلن: " + String(error) };
  }
}

export async function updatePlan(input: {
  id: string;
  title: string;
  durationMonths: number;
  price: number | string;
  discountPercent?: number | string;
  isActive: boolean;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const existing = await db.subscriptionPlan.findUnique({ where: { id: input.id } });
    if (!existing) return { ok: false, message: "پلن پیدا نشد." };
    const title = optionalString(input.title, 60);
    if (!title) return { ok: false, message: "عنوان پلن را وارد کنید." };
    const months = Number(input.durationMonths);
    if (!Number.isFinite(months) || months < 1 || months > 120) {
      return { ok: false, message: "مدت اشتراک باید بین ۱ تا ۱۲۰ ماه باشد." };
    }
    const price = amountFrom(input.price);
    if (price === null) return { ok: false, message: "قیمت معتبر نیست." };
    const discountPercent = discountFrom(input.discountPercent);
    if (discountPercent === null) return { ok: false, message: "درصد تخفیف معتبر نیست (۰ تا ۹۰)." };
    await db.subscriptionPlan.update({
      where: { id: input.id },
      data: {
        title,
        durationMonths: Math.round(months),
        price,
        discountPercent,
        isActive: input.isActive,
      },
    });
    refresh();
    return { ok: true, message: "پلن به‌روزرسانی شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش پلن: " + String(error) };
  }
}

// ---------- اشتراک‌ها ----------

function validateSubscriptionInput(input: {
  amount: number | string;
  startDate: string;
  endDate: string;
  status: string;
}): { amount: number; startIso: string; endIso: string } | { error: string } {
  const amount = amountFrom(input.amount);
  if (amount === null) return { error: "مبلغ معتبر نیست." };
  const startIso = jalaliToIso(input.startDate || "");
  if (!startIso) return { error: "تاریخ شروع معتبر نیست (نمونه: 1404/08/01)." };
  const endIso = jalaliToIso(input.endDate || "");
  if (!endIso) return { error: "تاریخ پایان معتبر نیست (نمونه: 1404/08/01)." };
  if (endIso <= startIso) return { error: "تاریخ پایان باید بعد از تاریخ شروع باشد." };
  if (!SUB_STATUSES.includes(input.status)) return { error: "وضعیت معتبر نیست." };
  return { amount, startIso, endIso };
}

export async function createSubscription(input: {
  garageId: string;
  planId: string | null;
  amount: number | string;
  startDate: string; // شمسی
  endDate: string; // شمسی
  status: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const garage = await db.garage.findUnique({ where: { id: input.garageId } });
    if (!garage) return { ok: false, message: "تعمیرگاه انتخاب‌شده معتبر نیست." };
    if (input.planId) {
      const plan = await db.subscriptionPlan.findUnique({ where: { id: input.planId } });
      if (!plan) return { ok: false, message: "پلن انتخاب‌شده معتبر نیست." };
    }
    const v = validateSubscriptionInput(input);
    if ("error" in v) return { ok: false, message: v.error };

    const created = await db.subscription.create({
      data: {
        garageId: input.garageId,
        planId: input.planId || null,
        amount: v.amount,
        startDate: new Date(v.startIso + "T00:00:00.000Z"),
        endDate: new Date(v.endIso + "T00:00:00.000Z"),
        status: input.status,
      },
    });

    // ثبت خودکار پرداخت برای اشتراک فعال
    if (input.status === "active") {
      await db.payment.create({
        data: {
          garageId: input.garageId,
          subscriptionId: created.id,
          amount: v.amount,
          method: "manual",
          status: "paid",
          note: "ثبت اشتراک جدید",
          paidAt: new Date(),
        },
      });
    }
    refresh();
    return { ok: true, message: "اشتراک با موفقیت ثبت شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت اشتراک: " + String(error) };
  }
}

export async function updateSubscription(input: {
  id: string;
  planId: string | null;
  amount: number | string;
  startDate: string;
  endDate: string;
  status: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const existing = await db.subscription.findUnique({ where: { id: input.id } });
    if (!existing) return { ok: false, message: "اشتراک پیدا نشد." };
    if (input.planId) {
      const plan = await db.subscriptionPlan.findUnique({ where: { id: input.planId } });
      if (!plan) return { ok: false, message: "پلن انتخاب‌شده معتبر نیست." };
    }
    const v = validateSubscriptionInput(input);
    if ("error" in v) return { ok: false, message: v.error };

    await db.subscription.update({
      where: { id: input.id },
      data: {
        planId: input.planId || null,
        amount: v.amount,
        startDate: new Date(v.startIso + "T00:00:00.000Z"),
        endDate: new Date(v.endIso + "T00:00:00.000Z"),
        status: input.status,
      },
    });
    refresh();
    return { ok: true, message: "تغییرات اشتراک ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش اشتراک: " + String(error) };
  }
}

/**
 * تمدید اشتراک — منطق اصلی:
 * تمدید = ثبت رکورد جدید با پیوند renewedFromId، حفظ سابقه،
 * منقضی‌کردن رکورد قبلی فقط در صورت فعال‌بودن، و ثبت خودکار پرداخت.
 * ترتیب ایمن: اول درج رکورد جدید؛ بعد به‌روزرسانی قبلی.
 */
export async function renewSubscription(input: {
  subscriptionId: string;
  planId: string | null;
  amount: number | string;
  startDate: string; // شمسی
  endDate: string; // شمسی
  status: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "شما اجازه انجام این عملیات را ندارید." };

    if (!input.subscriptionId) return { ok: false, message: "شناسه اشتراک مشخص نیست." };

    const oldSubscription = await db.subscription.findUnique({
      where: { id: input.subscriptionId },
    });
    if (!oldSubscription) return { ok: false, message: "اشتراک موردنظر پیدا نشد." };

    if (input.planId) {
      const plan = await db.subscriptionPlan.findUnique({ where: { id: input.planId } });
      if (!plan) return { ok: false, message: "پلن انتخاب‌شده معتبر نیست." };
    }

    const v = validateSubscriptionInput(input);
    if ("error" in v) return { ok: false, message: v.error };

    // ۱) ثبت رکورد جدید (سابقه تمدیدها حفظ می‌شود)
    const created = await db.subscription.create({
      data: {
        garageId: oldSubscription.garageId,
        planId: input.planId || null,
        amount: v.amount,
        startDate: new Date(v.startIso + "T00:00:00.000Z"),
        endDate: new Date(v.endIso + "T00:00:00.000Z"),
        status: input.status,
        renewedFromId: oldSubscription.id,
      },
    });

    // ۲) منقضی‌کردن اشتراک قبلی (فقط اگر فعال بود)
    if (oldSubscription.status === "active") {
      await db.subscription.update({
        where: { id: oldSubscription.id },
        data: { status: "expired" },
      });
    }

    // ۳) ثبت خودکار پرداخت برای اشتراک فعال جدید
    if (input.status === "active") {
      await db.payment.create({
        data: {
          garageId: oldSubscription.garageId,
          subscriptionId: created.id,
          amount: v.amount,
          method: "manual",
          status: "paid",
          note: "پرداخت تمدید اشتراک",
          paidAt: new Date(),
        },
      });
    }

    refresh();
    return { ok: true, message: "تمدید اشتراک با موفقیت ثبت شد." };
  } catch (error) {
    return { ok: false, message: "خطا در تمدید اشتراک: " + String(error) };
  }
}

// ---------- درخواست‌های اشتراک تعمیرگاه‌ها (تأیید قرارداد و واریزی) ----------

/**
 * تأیید درخواست اشتراک تعمیرگاه:
 * فعال‌سازی با تاریخ‌های انتخابی، منقضی‌کردن اشتراک فعال قبلی (زنجیره تمدید)
 * و ثبت پرداخت «کارت به کارت» تأییدشده.
 */
export async function approveSubscriptionRequest(input: {
  id: string;
  startDate: string; // شمسی
  endDate: string; // شمسی
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const sub = await db.subscription.findUnique({ where: { id: input.id } });
    if (!sub) return { ok: false, message: "درخواست پیدا نشد." };
    if (sub.status !== "pending") {
      return { ok: false, message: "این درخواست قبلاً بررسی شده است." };
    }

    const startIso = jalaliToIso(input.startDate || "");
    if (!startIso) return { ok: false, message: "تاریخ شروع معتبر نیست (نمونه: 1404/08/01)." };
    const endIso = jalaliToIso(input.endDate || "");
    if (!endIso) return { ok: false, message: "تاریخ پایان معتبر نیست (نمونه: 1404/08/01)." };
    if (endIso <= startIso) return { ok: false, message: "تاریخ پایان باید بعد از تاریخ شروع باشد." };

    // منقضی‌کردن اشتراک فعال قبلی (اگر غیر از همین باشد) + پیوند زنجیره تمدید
    const currentActive = await db.subscription.findFirst({
      where: { garageId: sub.garageId, status: "active" },
    });

    await db.subscription.update({
      where: { id: sub.id },
      data: {
        status: "active",
        startDate: new Date(startIso + "T00:00:00.000Z"),
        endDate: new Date(endIso + "T00:00:00.000Z"),
        renewedFromId: currentActive && currentActive.id !== sub.id ? currentActive.id : sub.renewedFromId,
      },
    });
    if (currentActive && currentActive.id !== sub.id && currentActive.status === "active") {
      await db.subscription.update({
        where: { id: currentActive.id },
        data: { status: "expired" },
      });
    }

    await db.payment.create({
      data: {
        garageId: sub.garageId,
        subscriptionId: sub.id,
        amount: sub.amount,
        method: "card",
        status: "paid",
        note: sub.paymentRef ? `تأیید واریزی تعمیرگاه — پیگیری: ${sub.paymentRef}` : "تأیید واریزی تعمیرگاه",
        paidAt: new Date(),
      },
    });
    refresh();
    return { ok: true, message: "اشتراک فعال شد و مجوز استفاده صادر گردید." };
  } catch (error) {
    return { ok: false, message: "خطا در تأیید درخواست: " + String(error) };
  }
}

/** رد درخواست اشتراک با ذکر دلیل (برای تعمیرگاه نمایش داده می‌شود) */
export async function rejectSubscriptionRequest(input: {
  id: string;
  note: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const sub = await db.subscription.findUnique({ where: { id: input.id } });
    if (!sub) return { ok: false, message: "درخواست پیدا نشد." };
    if (sub.status !== "pending") {
      return { ok: false, message: "این درخواست قبلاً بررسی شده است." };
    }
    const note = optionalString(input.note, 300);
    if (!note) return { ok: false, message: "دلیل رد درخواست را بنویسید." };

    await db.subscription.update({
      where: { id: sub.id },
      data: { status: "rejected", adminNote: note },
    });
    refresh();
    return { ok: true, message: "درخواست رد شد." };
  } catch (error) {
    return { ok: false, message: "خطا در رد درخواست: " + String(error) };
  }
}

// ---------- قطع/وصل دسترسی تعمیرگاه ----------

export async function setGarageAccess(input: {
  id: string;
  blocked: boolean;
  reason?: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const garage = await db.garage.findUnique({ where: { id: input.id } });
    if (!garage) return { ok: false, message: "تعمیرگاه پیدا نشد." };

    const reason = optionalString(input.reason, 300);
    if (input.blocked && !reason) {
      return { ok: false, message: "دلیل قطع دسترسی را بنویسید (برای تعمیرگاه نمایش داده می‌شود)." };
    }
    await db.garage.update({
      where: { id: input.id },
      data: { accessBlocked: input.blocked, blockReason: input.blocked ? reason : null },
    });
    refresh();
    return {
      ok: true,
      message: input.blocked ? "دسترسی تعمیرگاه قطع شد." : "دسترسی تعمیرگاه بازگردانده شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر دسترسی: " + String(error) };
  }
}

// ---------- لینک اختصاصی تعمیرگاه (صفحه عمومی /g/<slug>) ----------

// لینک‌های رزروشده که نباید به تعمیرگاه داده شوند
const RESERVED_SLUGS = new Set(["api", "admin", "login", "g", "www", "mygarage", "garageos"]);

/** تنظیم یا حذف لینک اختصاصی تعمیرگاه؛ رشته خالی = حذف لینک */
export async function setGarageSlug(input: { id: string; slug: string }): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const garage = await db.garage.findUnique({ where: { id: input.id } });
    if (!garage) return { ok: false, message: "تعمیرگاه پیدا نشد." };

    const raw = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
    if (!raw) {
      await db.garage.update({ where: { id: garage.id }, data: { slug: null } });
      refresh();
      return { ok: true, message: "لینک اختصاصی حذف شد." };
    }

    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(raw) || raw.includes("--")) {
      return {
        ok: false,
        message:
          "لینک باید ۳ تا ۴۰ کاراکتر و فقط حروف انگلیسی کوچک، عدد و خط تیره باشد (خط تیره در ابتدا/انتها و پشت‌سرهم مجاز نیست). مثال: alireza-repair",
      };
    }
    if (RESERVED_SLUGS.has(raw)) {
      return { ok: false, message: "این لینک رزرو شده است؛ لینک دیگری انتخاب کنید." };
    }
    const clash = await db.garage.findUnique({ where: { slug: raw } });
    if (clash && clash.id !== garage.id) {
      return { ok: false, message: "این لینک قبلاً به تعمیرگاه دیگری داده شده است." };
    }

    await db.garage.update({ where: { id: garage.id }, data: { slug: raw } });
    refresh();
    return { ok: true, message: `لینک اختصاصی ذخیره شد: /g/${raw}` };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره لینک اختصاصی: " + String(error) };
  }
}

/** نمایش/مخفی‌کردن تعمیرگاه در لیست عمومی پورتال (لینک اختصاصی مستقل از این است) */
export async function setGarageDirectoryVisible(input: {
  id: string;
  visible: boolean;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };

    const garage = await db.garage.findUnique({ where: { id: input.id } });
    if (!garage) return { ok: false, message: "تعمیرگاه پیدا نشد." };

    await db.garage.update({
      where: { id: garage.id },
      data: { showInDirectory: input.visible },
    });
    refresh();
    return {
      ok: true,
      message: input.visible
        ? "تعمیرگاه در لیست عمومی پورتال نمایش داده می‌شود."
        : "تعمیرگاه از لیست عمومی مخفی شد (لینک اختصاصی همچنان کار می‌کند).",
    };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر نمایش لیست: " + String(error) };
  }
}

// ---------- تنظیمات سیستمی ----------

export async function updatePaymentSetting(input: { value: string }): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const value = optionalString(input.value, 500) ?? "";
    await db.setting.upsert({
      where: { key: "payment_info" },
      create: { key: "payment_info", value },
      update: { value },
    });
    refresh();
    return { ok: true, message: "اطلاعات پرداخت ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره تنظیمات: " + String(error) };
  }
}

/**
 * تنظیمات سرویس پیامک ورود مشتری (کد یکبار مصرف).
 * کلید API کاوه‌نگار — در صورت خالی بودن، «حالت آزمایشی» فعال است
 * (کد به‌جای ارسال پیامک در صفحه ورود نمایش داده می‌شود).
 */
export async function updateSmsSettings(input: {
  apiKey: string;
  sender: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const apiKey = (input.apiKey || "").trim().slice(0, 200);
    const sender = (input.sender || "").trim().slice(0, 30);
    await db.setting.upsert({
      where: { key: "sms_api_key" },
      create: { key: "sms_api_key", value: apiKey },
      update: { value: apiKey },
    });
    await db.setting.upsert({
      where: { key: "sms_sender" },
      create: { key: "sms_sender", value: sender },
      update: { value: sender },
    });
    refresh();
    return {
      ok: true,
      message: apiKey
        ? "تنظیمات پیامک ذخیره شد؛ ارسال واقعی پیامک و تماس فعال است."
        : "ذخیره شد؛ حالت آزمایشی فعال است (کد در صفحه ورود نمایش داده می‌شود).",
    };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره تنظیمات پیامک: " + String(error) };
  }
}

// ---------- پشتیبانی کلی: تنظیمات مدیر سیستم + گفت‌وگو با تعمیرگاه‌ها ----------

/** تنظیمات پشتیبانی مدیر سیستم: شماره تماس + متن دلخواه + برندینگ فاکتور */
export async function updatePlatformSupportSettings(input: {
  phone: string;
  text: string;
  invoiceBranding: boolean;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const phone = optionalString(input.phone, 20) ?? "";
    const text = optionalString(input.text, 2000) ?? "";
    const branding = input.invoiceBranding ? "1" : "0";
    await db.setting.upsert({ where: { key: "platform_support_phone" }, create: { key: "platform_support_phone", value: phone }, update: { value: phone } });
    await db.setting.upsert({ where: { key: "platform_support_text" }, create: { key: "platform_support_text", value: text }, update: { value: text } });
    await db.setting.upsert({ where: { key: "invoice_branding" }, create: { key: "invoice_branding", value: branding }, update: { value: branding } });
    refresh();
    return { ok: true, message: "تنظیمات پشتیبانی ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره تنظیمات: " + String(error) };
  }
}

/** پاسخ مدیر سیستم به تیکت یک تعمیرگاه */
export async function sendAdminTicketReply(input: {
  garageId: string;
  body: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const body = optionalString(input.body, 2000);
    if (!body) return { ok: false, message: "متن پیام را بنویسید." };
    const garage = await db.garage.findUnique({ where: { id: input.garageId } });
    if (!garage) return { ok: false, message: "تعمیرگاه پیدا نشد." };
    await db.platformTicket.create({
      data: { garageId: garage.id, sender: "admin", body },
    });
    refresh();
    return { ok: true, message: "پاسخ برای تعمیرگاه ارسال شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ارسال پاسخ: " + String(error) };
  }
}

/** حذف حساب پورتال یک مشتری (توسط مدیر کل) */
export async function deletePortalAccountAdmin(portalAccountId: string): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const account = await db.portalAccount.findUnique({ where: { id: portalAccountId } });
    if (!account) return { ok: false, message: "حساب مشتری پیدا نشد." };
    await db.portalAccount.delete({ where: { id: account.id } });
    refresh();
    return { ok: true, message: `حساب «${account.fullName}» با همه رزروها و گفت‌وگوهایش حذف شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در حذف حساب مشتری: " + String(error) };
  }
}

/** تغییر رمز حساب پورتال یک مشتری (توسط مدیر کل) */
export async function resetPortalPasswordAdmin(input: {
  portalAccountId: string;
  password: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const account = await db.portalAccount.findUnique({ where: { id: input.portalAccountId } });
    if (!account) return { ok: false, message: "حساب مشتری پیدا نشد." };
    const password = (input.password ?? "").trim();
    if (password.length < 6) return { ok: false, message: "رمز عبور حداقل ۶ کاراکتر باشد." };
    await db.portalAccount.update({
      where: { id: account.id },
      data: { passwordHash: hashPassword(password) },
    });
    refresh();
    return { ok: true, message: `رمز «${account.fullName}» عوض شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر رمز مشتری: " + String(error) };
  }
}

/** تغییر رمز هر حساب کاربری تعمیرگاه (توسط مدیر کل، برای پشتیبانی) */
export async function resetGarageUserPasswordAdmin(input: {
  userId: string;
  password: string;
}): Promise<ActionResult> {
  try {
    const admin = await requireSuperAdmin();
    if (!admin) return { ok: false, message: "دسترسی غیرمجاز." };
    const target = await db.user.findUnique({ where: { id: input.userId } });
    if (!target || !target.garageId) return { ok: false, message: "کاربر پیدا نشد." };
    const password = (input.password ?? "").trim();
    if (password.length < 6) return { ok: false, message: "رمز عبور حداقل ۶ کاراکتر باشد." };
    await db.user.update({
      where: { id: target.id },
      data: { password: hashPassword(password) },
    });
    refresh();
    return { ok: true, message: `رمز «${target.fullName}» عوض شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر رمز کاربر: " + String(error) };
  }
}
