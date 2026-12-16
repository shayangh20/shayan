"use server";

/**
 * عملیات سروری پورتال مشتریان — ثبت‌نام، ورود، رزرو نوبت و دریافت عکس
 */

import { revalidatePath } from "next/cache";
import { randomInt } from "crypto";
import { db } from "@/lib/db";
import { sendOtpCode } from "@/lib/sms";
import {
  setPortalCookie,
  clearPortalCookie,
  getSessionPortal,
  type SessionPortal,
} from "@/lib/portal-auth";
import { getSessionUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { toLatinDigits, todayTehranIso, addDaysIso } from "@/lib/jalali";
import {
  buildSchedule,
  validateSlotPick,
  type GarageScheduleConfig,
} from "@/lib/schedule";
import { vehicleLabel } from "@/lib/labels";

export type ActionResult = { ok: boolean; message?: string };

function refresh() {
  revalidatePath("/");
}

function normalizePhone(value: unknown): string {
  const raw = typeof value === "string" ? toLatinDigits(value).replace(/[\s-]/g, "") : "";
  return raw;
}

function optionalString(value: unknown, maxLen = 300): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

function isValidMobile(phone: string): boolean {
  return /^09\d{9}$/.test(phone);
}

// ---------- احراز هویت مشتری ----------

export async function portalRegister(input: {
  fullName: string;
  phone: string;
  password: string;
}): Promise<ActionResult> {
  try {
    const fullName = (input.fullName || "").trim().slice(0, 120);
    const phone = normalizePhone(input.phone);
    const password = typeof input.password === "string" ? input.password : "";

    if (fullName.length < 3) return { ok: false, message: "نام و نام خانوادگی را کامل وارد کنید." };
    if (!isValidMobile(phone)) {
      return { ok: false, message: "شماره موبایل معتبر نیست. مثال: 09121234567" };
    }
    if (password.length < 6) return { ok: false, message: "رمز عبور باید حداقل ۶ کاراکتر باشد." };

    const existing = await db.portalAccount.findUnique({ where: { phone } });
    if (existing) {
      return { ok: false, message: "با این شماره موبایل قبلاً ثبت‌نام شده است. وارد شوید." };
    }
    const account = await db.portalAccount.create({
      data: { phone, fullName, passwordHash: hashPassword(password) },
    });
    await setPortalCookie(account.id);
    refresh();
    return { ok: true, message: "ثبت‌نام انجام شد. خوش آمدید!" };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت‌نام: " + String(error) };
  }
}

export async function portalLogin(input: {
  phone: string;
  password: string;
}): Promise<ActionResult> {
  try {
    const phone = normalizePhone(input.phone);
    const password = typeof input.password === "string" ? input.password : "";
    if (!phone || !password) return { ok: false, message: "شماره موبایل و رمز عبور را وارد کنید." };

    const account = await db.portalAccount.findUnique({ where: { phone } });
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return { ok: false, message: "شماره موبایل یا رمز عبور اشتباه است." };
    }
    await setPortalCookie(account.id);
    refresh();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: "خطا در ورود: " + String(error) };
  }
}

export async function portalLogout(): Promise<ActionResult> {
  await clearPortalCookie();
  refresh();
  return { ok: true };
}

// ---------- ورود با کد یکبار مصرف (پیامک / تماس تلفنی) ----------

const OTP_TTL_SECONDS = 180; // اعتبار کد: ۳ دقیقه
const OTP_MAX_ATTEMPTS = 5; // حداکثر تلاش برای هر کد
const OTP_RESEND_COOLDOWN_MS = 60_000; // فاصله حداقلی بین دو ارسال
const OTP_WINDOW_MS = 10 * 60_000; // بازه محاسبه سقف درخواست
const OTP_MAX_PER_WINDOW = 5; // حداکثر ۵ کد در ۱۰ دقیقه

export async function portalRequestOtp(input: {
  phone: string;
  channel: string;
}): Promise<
  ActionResult & {
    demo?: boolean; // حالت آزمایشی: کد در UI نمایش داده شود
    code?: string; // فقط در حالت آزمایشی
    expiresIn?: number;
    resendAfter?: number;
  }
> {
  try {
    const phone = normalizePhone(input.phone);
    if (!isValidMobile(phone)) {
      return { ok: false, message: "شماره موبایل معتبر نیست. مثال: 09121234567" };
    }
    const channel = input.channel === "voice" ? "voice" : "sms";

    // حساب باید از قبل موجود باشد (ورود، نه ثبت‌نام)
    const account = await db.portalAccount.findUnique({ where: { phone } });
    if (!account) {
      return {
        ok: false,
        message: "حسابی با این شماره موبایل پیدا نشد. ابتدا ثبت‌نام کنید.",
      };
    }

    const now = Date.now();
    // سقف درخواست در ۱۰ دقیقه اخیر
    const recentCount = await db.otpCode.count({
      where: { phone, createdAt: { gte: new Date(now - OTP_WINDOW_MS) } },
    });
    if (recentCount >= OTP_MAX_PER_WINDOW) {
      return {
        ok: false,
        message: "تعداد درخواست کد بیش از حد مجاز است. لطفاً چند دقیقه دیگر تلاش کنید.",
      };
    }
    // فاصله حداقلی بین دو ارسال
    const last = await db.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
    if (last && now - last.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
      const wait = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (now - last.createdAt.getTime())) / 1000
      );
      return {
        ok: false,
        message: `برای ارسال مجدد، ${wait.toLocaleString("fa-IR")} ثانیه صبر کنید.`,
      };
    }

    const code = String(randomInt(100000, 1000000));
    await db.otpCode.create({
      data: {
        phone,
        code,
        channel,
        expiresAt: new Date(now + OTP_TTL_SECONDS * 1000),
      },
    });
    // پاک‌سازی کدهای منقضیِ قدیمی همین شماره
    await db.otpCode.deleteMany({
      where: { phone, expiresAt: { lt: new Date(now - 24 * 3600_000) } },
    });

    const send = await sendOtpCode(phone, code, channel);
    if (!send.sent) {
      return { ok: false, message: send.error ?? "ارسال کد ناموفق بود. دوباره تلاش کنید." };
    }

    return {
      ok: true,
      demo: send.demo,
      code: send.demo ? code : undefined,
      expiresIn: OTP_TTL_SECONDS,
      resendAfter: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000),
      message:
        channel === "voice"
          ? "تماس تلفنی برقرار می‌شود؛ کد برای شما خوانده خواهد شد."
          : "کد ورود پیامک شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در ارسال کد: " + String(error) };
  }
}

export async function portalVerifyOtp(input: {
  phone: string;
  code: string;
}): Promise<ActionResult> {
  try {
    const phone = normalizePhone(input.phone);
    if (!isValidMobile(phone)) return { ok: false, message: "شماره موبایل معتبر نیست." };
    const code = toLatinDigits(typeof input.code === "string" ? input.code : "").replace(/\D/g, "");
    if (code.length !== 6) return { ok: false, message: "کد ۶ رقمی را کامل وارد کنید." };

    const record = await db.otpCode.findFirst({
      where: { phone, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!record) {
      return {
        ok: false,
        message: "کد فعال پیدا نشد یا منقضی شده است. دوباره درخواست کد بدهید.",
      };
    }

    if (record.code !== code) {
      const attempts = record.attempts + 1;
      const invalidate = attempts >= OTP_MAX_ATTEMPTS;
      await db.otpCode.update({
        where: { id: record.id },
        data: { attempts, usedAt: invalidate ? new Date() : undefined },
      });
      return {
        ok: false,
        message: invalidate
          ? "کد چند بار اشتباه وارد شد و باطل گردید. دوباره درخواست کد بدهید."
          : `کد اشتباه است (${attempts.toLocaleString("fa-IR")} از ۵ تلاش).`,
      };
    }

    await db.otpCode.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    const account = await db.portalAccount.findUnique({ where: { phone } });
    if (!account) return { ok: false, message: "حسابی با این شماره پیدا نشد." };

    await setPortalCookie(account.id);
    refresh();
    return { ok: true, message: "ورود موفق. خوش آمدید!" };
  } catch (error) {
    return { ok: false, message: "خطا در بررسی کد: " + String(error) };
  }
}

// ---------- رزرو نوبت ----------

/** شمارش رزروهای فعال یک تعمیرگاه به صورت "date|slot" → تعداد */
async function bookedCountsOf(garageId: string, fromIso: string): Promise<Map<string, number>> {
  const bookings = await db.booking.findMany({
    where: {
      garageId,
      status: { in: ["PENDING", "CONFIRMED", "CONVERTED"] },
      date: { gte: fromIso },
    },
    select: { date: true, slot: true },
  });
  const map = new Map<string, number>();
  for (const b of bookings) {
    const key = `${b.date}|${b.slot}`;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function configOf(g: {
  workStart: string;
  workEnd: string;
  slotMinutes: number;
  slotCapacity: number;
  closedDays: string;
}): GarageScheduleConfig {
  return {
    workStart: g.workStart,
    workEnd: g.workEnd,
    slotMinutes: g.slotMinutes,
    slotCapacity: g.slotCapacity,
    closedDays: g.closedDays,
  };
}

export async function createBooking(input: {
  garageId: string;
  date: string;
  slot: string;
  problem: string;
  vehicleId?: string | null;
  vehicleMake?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
}): Promise<ActionResult> {
  try {
    const portal = await getSessionPortal();
    if (!portal) return { ok: false, message: "ابتدا وارد حساب مشتری خود شوید." };

    const garage = await db.garage.findUnique({ where: { id: input.garageId } });
    if (!garage) return { ok: false, message: "تعمیرگاه پیدا نشد." };
    // گیت اشتراک حذف شد: فهرست عمومی پورتال فقط تعمیرگاه‌های مشترک را نشان می‌دهد
    // و رزرو از لینک اختصاصی (/g/<slug>) هم باید برای همه تعمیرگاه‌ها کار کند.

    const problem = (input.problem || "").trim().slice(0, 1000);
    if (problem.length < 5) {
      return { ok: false, message: "شرح مشکل خودرو را بنویسید (حداقل ۵ کاراکتر)." };
    }

    // خودرو: یا از بین خودروهای قبلی مشتری یا مشخصات جدید
    let vehicleId: string | null = null;
    let vehicleMake: string | null = null;
    let vehicleModel: string | null = null;
    let vehiclePlate: string | null = null;

    if (input.vehicleId) {
      const vehicle = await db.vehicle.findUnique({
        where: { id: input.vehicleId },
        include: { customer: { select: { phone: true } } },
      });
      if (!vehicle || vehicle.customer.phone !== portal.phone) {
        return { ok: false, message: "خودرو انتخاب‌شده به حساب شما تعلق ندارد." };
      }
      vehicleId = vehicle.id;
      vehicleMake = vehicle.make;
      vehicleModel = vehicle.model;
      vehiclePlate = vehicle.plate;
    } else {
      vehicleMake = (input.vehicleMake || "").trim().slice(0, 60);
      vehicleModel = (input.vehicleModel || "").trim().slice(0, 60);
      vehiclePlate = (input.vehiclePlate || "").trim().slice(0, 40) || null;
      if (!vehicleMake || !vehicleModel) {
        return { ok: false, message: "سازنده و مدل خودرو را وارد کنید." };
      }
    }

    // اعتبارسنجی نوبت با برنامه زنده تعمیرگاه
    const fromIso = todayTehranIso();
    const booked = await bookedCountsOf(garage.id, fromIso);
    const error = validateSlotPick(configOf(garage), booked, input.date, input.slot);
    if (error) return { ok: false, message: error };

    await db.booking.create({
      data: {
        portalAccountId: portal.id,
        garageId: garage.id,
        date: input.date,
        slot: input.slot,
        problem,
        vehicleId,
        vehicleMake,
        vehicleModel,
        vehiclePlate,
        status: "PENDING",
      },
    });
    refresh();
    return { ok: true, message: "نوبت شما ثبت شد و در انتظار تأیید تعمیرگاه است." };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت نوبت: " + String(error) };
  }
}

export async function cancelMyBooking(bookingId: string): Promise<ActionResult> {
  try {
    const portal = await getSessionPortal();
    if (!portal) return { ok: false, message: "ابتدا وارد حساب مشتری خود شوید." };

    const booking = await db.booking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.portalAccountId !== portal.id) {
      return { ok: false, message: "رزرو پیدا نشد." };
    }
    if (!["PENDING", "CONFIRMED"].includes(booking.status)) {
      return { ok: false, message: "این رزرو قابل لغو نیست." };
    }
    await db.booking.update({ where: { id: bookingId }, data: { status: "CANCELLED" } });
    refresh();
    return { ok: true, message: "رزرو لغو شد." };
  } catch (error) {
    return { ok: false, message: "خطا در لغو رزرو: " + String(error) };
  }
}

// ---------- دریافت عکس با کنترل دسترسی ----------

export async function getPhotoData(
  photoId: string
): Promise<{ ok: boolean; mime?: string; data?: string; caption?: string | null; message?: string }> {
  try {
    const photo = await db.photo.findUnique({
      where: { id: photoId },
      include: {
        intake: {
          include: {
            vehicle: { include: { customer: { select: { phone: true, garageId: true } } } },
          },
        },
      },
    });
    if (!photo) return { ok: false, message: "عکس پیدا نشد." };

    // دسترسی مشتری: عکس باید متعلق به خودروی خودش باشد
    const portal = await getSessionPortal();
    if (portal && photo.intake.vehicle.customer.phone === portal.phone) {
      return { ok: true, mime: photo.mime, data: photo.data, caption: photo.caption };
    }
    // دسترسی کارمند تعمیرگاه
    const user = await getSessionUser();
    if (user?.garageId && photo.intake.vehicle.customer.garageId === user.garageId) {
      return { ok: true, mime: photo.mime, data: photo.data, caption: photo.caption };
    }
    return { ok: false, message: "دسترسی به این عکس مجاز نیست." };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت عکس: " + String(error) };
  }
}

export async function getPortalSession(): Promise<SessionPortal | null> {
  return getSessionPortal();
}

// ---------- دریافت فایل PDF فاکتور با کنترل دسترسی ----------

export async function getInvoiceFileData(
  fileId: string
): Promise<{ ok: boolean; fileName?: string; data?: string; message?: string }> {
  try {
    const file = await db.invoiceFile.findUnique({
      where: { id: fileId },
      include: {
        intake: {
          include: {
            vehicle: { include: { customer: { select: { phone: true, garageId: true } } } },
          },
        },
      },
    });
    if (!file) return { ok: false, message: "فایل پیدا نشد." };

    // دسترسی مشتری: فایل باید متعلق به خودروی خودش باشد
    const portal = await getSessionPortal();
    if (portal && file.intake.vehicle.customer.phone === portal.phone) {
      return { ok: true, fileName: file.fileName, data: file.data };
    }
    // دسترسی کارمند تعمیرگاه
    const user = await getSessionUser();
    if (user?.garageId && file.intake.vehicle.customer.garageId === user.garageId) {
      return { ok: true, fileName: file.fileName, data: file.data };
    }
    return { ok: false, message: "دسترسی به این فایل مجاز نیست." };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت فایل: " + String(error) };
  }
}

/** ارسال پیام پشتیبانی از مشتری به تعمیرگاه (ساخت/یافتن خودکار گفت‌وگو) */
export async function sendPortalSupportMessage(input: {
  garageId: string;
  body: string;
}): Promise<ActionResult> {
  try {
    const portal = await getSessionPortal();
    if (!portal) return { ok: false, message: "ابتدا وارد حساب مشتری شوید." };
    const body = optionalString(input.body, 1000);
    if (!body) return { ok: false, message: "متن پیام را بنویسید." };
    const garage = await db.garage.findUnique({
      where: { id: input.garageId },
      select: { id: true, accessBlocked: true },
    });
    if (!garage || garage.accessBlocked) return { ok: false, message: "تعمیرگاه پیدا نشد." };
    const thread = await db.supportThread.upsert({
      where: { garageId_portalAccountId: { garageId: garage.id, portalAccountId: portal.id } },
      create: { garageId: garage.id, portalAccountId: portal.id },
      update: {},
    });
    await db.supportMessage.create({
      data: { threadId: thread.id, sender: "portal", body },
    });
    await db.supportThread.update({ where: { id: thread.id }, data: { lastAt: new Date() } });
    revalidatePath("/");
    return { ok: true, message: "پیام شما ارسال شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ارسال پیام: " + String(error) };
  }
}
