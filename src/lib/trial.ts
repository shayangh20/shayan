// پلن دوره تستی هفتگی رایگان MyGarage
// این پلن «یکی از» پلن‌های اشتراک است (در کنار ماهانه، سه‌ماهه، شش‌ماهه و سالانه)
// و به‌صورت خودکار در دیتابیس تضمین می‌شود.

import { addDaysIso, suggestedEndIso } from "@/lib/jalali";

export const TRIAL_PLAN_TITLE = "دوره تستی هفتگی رایگان";
export const TRIAL_DAYS = 7; // هفت روز تقویمی (شامل روز فعال‌سازی)

// پلن‌های استاندارد فروش — اگر در دیتابیس موجود نباشند، خودکار ساخته می‌شوند
export const STANDARD_PLANS: { title: string; durationMonths: number; price: number }[] = [
  { title: "ماهانه", durationMonths: 1, price: 7_000_000 },
  { title: "سه‌ماهه", durationMonths: 3, price: 21_000_000 },
  { title: "شش‌ماهه", durationMonths: 6, price: 42_000_000 },
  { title: "سالانه", durationMonths: 12, price: 84_000_000 },
];

/** تاریخ پایان دوره ۷ روزه (شمسی ISO) — پایان inclusive است */
export function trialEndIso(startIso: string): string {
  const base = (startIso || "").slice(0, 10);
  const d = new Date(base + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return base;
  d.setUTCDate(d.getUTCDate() + TRIAL_DAYS - 1);
  return d.toISOString().slice(0, 10);
}

/** برچسب مدت پلن برای نمایش: مدت صفر = دوره تستی هفتگی */
export function planDurationLabel(months: number | null | undefined): string {
  if (!months || months <= 0) return "هفتگی (تستی)";
  return `${months.toLocaleString("fa-IR")} ماه`;
}

/**
 * تاریخ پایان پیشنهادی دوره بر اساس پلن انتخابی:
 * پلن هفتگی تستی (مدت ۰ ماه) = ۷ روز تقویمی شامل روز فعال‌سازی؛
 * سایر پلن‌ها = پایان ماه‌شمار معمول (یک روز قبل از سالگرد شروع).
 */
export function planEndIso(startIso: string, durationMonths: number | null | undefined): string {
  if (!durationMonths || durationMonths <= 0) return addDaysIso(startIso, TRIAL_DAYS - 1);
  return suggestedEndIso(startIso, durationMonths);
}

/**
 * یافتن یا ساختن پلن دوره تستی هفتگی (مدت ۰ ماه = هفتگی، مبلغ ۰ = رایگان)
 * در دیتابیس‌های قدیمی ممکن است این پلن وجود نداشته باشد؛ اینجا خودکار ساخته می‌شود.
 */
export async function ensureTrialPlan(): Promise<{ id: string; title: string }> {
  const { db } = await import("@/lib/db");
  const existing = await db.subscriptionPlan.findFirst({
    where: { title: TRIAL_PLAN_TITLE },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return { id: existing.id, title: existing.title };
  const created = await db.subscriptionPlan.create({
    data: { title: TRIAL_PLAN_TITLE, durationMonths: 0, price: 0, isActive: true },
  });
  return { id: created.id, title: created.title };
}

/**
 * بازگرداندن پلن‌های استاندارد فروش اگر حذف شده باشند (فقط ساخت؛ پلن‌های موجود دست‌نخورده می‌مانند)
 * تا «همه پلن‌ها» همیشه در دسترس باشند و پلن تستی هفتگی هم به آن‌ها اضافه شود.
 */
export async function ensureStandardPlans(): Promise<void> {
  const { db } = await import("@/lib/db");
  await ensureTrialPlan();
  const titles = STANDARD_PLANS.map((p) => p.title);
  const existing = await db.subscriptionPlan.findMany({
    where: { title: { in: titles } },
    select: { title: true },
  });
  const have = new Set(existing.map((e) => e.title));
  const missing = STANDARD_PLANS.filter((p) => !have.has(p.title));
  if (missing.length > 0) {
    await db.subscriptionPlan.createMany({ data: missing.map((p) => ({ ...p, isActive: true })) });
  }
}
