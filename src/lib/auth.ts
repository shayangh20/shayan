// احراز هویت MyGarage — نشست‌های دیتابیسی قابل پیگیری و ابطال (ارتقای ۷)
// کوکی فقط یک توکن تصادفی است؛ دیتابیس هش آن را نگه می‌دارد تا:
//   ۱) هر ورود با دستگاه/آی‌پی/زمان ثبت شود  ۲) خروج از راه دور ممکن باشد
//   ۳) نشستِ بی‌فعالیتِ بیش از ۳۰ روز خودکار منقضی شود

import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { deviceLabelFrom, requestMeta } from "@/lib/device";

const COOKIE_NAME = "garageos_session";
const SECRET = "garageos-session-secret-1404";
const SESSION_IDLE_DAYS = 30; // نشست پس از این تعداد روز بی‌فعالیت منقضی می‌شود
const SESSION_COOKIE_DAYS = 30;
const LAST_SEEN_THROTTLE_MS = 60_000; // ثبت «آخرین فعالیت» حداکثر هر یک دقیقه

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export type SessionUser = {
  id: string;
  username: string;
  fullName: string;
  role: string;
  garageId: string | null;
  garageName: string | null;
  sessionId: string; // نشست فعلی — برای علامت‌گذاری «این دستگاه» و خروج از بقیه
};

/** ساخت نشست جدید و ست‌کردن کوکی (هش توکن در دیتابیس، خود توکن فقط در کوکی) */
export async function setSessionCookie(userId: string): Promise<void> {
  const { ip, ua } = await requestMeta();
  const token = randomBytes(32).toString("hex");
  const session = await db.userSession.create({
    data: {
      userId,
      tokenHash: sha256(token),
      ip,
      userAgent: ua,
      deviceLabel: deviceLabelFrom(ua),
    },
  });
  // خانه‌سازی: نشست‌های خیلی قدیمیِ همین کاربر (بیش از ۶۰ روز بی‌فعالیت) حذف شوند
  const houseCutoff = new Date(Date.now() - 60 * 24 * 3600 * 1000);
  await db.userSession
    .deleteMany({ where: { userId, lastSeenAt: { lt: houseCutoff } } })
    .catch(() => {});
  const store = await cookies();
  store.set(COOKIE_NAME, `v2.${session.id}.${token}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * SESSION_COOKIE_DAYS,
  });
}

/** خروج: ابطال نشست فعلی در دیتابیس + پاک‌کردن کوکی */
export async function clearSessionCookie(): Promise<void> {
  try {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (token && token.startsWith("v2.")) {
      const sid = token.split(".")[1];
      if (sid) {
        await db.userSession
          .updateMany({ where: { id: sid, revokedAt: null }, data: { revokedAt: new Date() } })
          .catch(() => {});
      }
    }
  } catch {
    // کوکی ممکن است در این زمینه در دسترس نباشد — ادامه بده
  }
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** ابطال یک نشست با شناسه (برای خروج از راه دور) */
export async function revokeSessionById(sessionId: string): Promise<void> {
  await db.userSession
    .updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } })
    .catch(() => {});
}

/** ابطال همهٔ نشست‌های فعال یک کاربر، جز نشست فعلی (تغییر رمز / خروج از بقیه دستگاه‌ها) */
export async function revokeAllSessionsOfUser(userId: string, exceptSessionId?: string): Promise<number> {
  const res = await db.userSession.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/** خواندن کاربر فعلی از کوکی نشست (توکن → هش → ردیف نشست → کاربر) */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (!token) return null;

    // فرمت قدیمی (پیش از ارتقای ۷) عمداً پذیرفته نمی‌شود — کوکی بی‌حالت قابل ابطال نبود
    if (!token.startsWith("v2.")) return null;
    const [, sid, tok] = token.split(".");
    if (!sid || !tok) return null;

    const row = await db.userSession.findUnique({ where: { id: sid } });
    if (!row || row.tokenHash !== sha256(tok) || row.revokedAt) return null;
    if (row.lastSeenAt.getTime() < Date.now() - SESSION_IDLE_DAYS * 24 * 3600 * 1000) {
      return null; // منقضی به دلیل بی‌فعالیت طولانی
    }
    // ثبت «آخرین فعالیت» با محدودیت زمانی تا روی هر درخواست دیتابیس ننویسیم
    if (Date.now() - row.lastSeenAt.getTime() > LAST_SEEN_THROTTLE_MS) {
      await db.userSession
        .update({ where: { id: row.id }, data: { lastSeenAt: new Date() } })
        .catch(() => {});
    }

    const user = await db.user.findUnique({
      where: { id: row.userId },
      include: { garage: { select: { name: true } } },
    });
    if (!user) return null;
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      garageId: user.garageId,
      garageName: user.garage?.name ?? null,
      sessionId: row.id,
    };
  } catch {
    return null;
  }
}

/** بررسی نام کاربری و رمز عبور برای ورود — هر ورود موفق یک نشست ثبت می‌کند */
export async function authenticate(
  username: string,
  password: string
): Promise<{ ok: boolean; message?: string }> {
  const uname = (username || "").trim();
  if (!uname || !password) {
    return { ok: false, message: "نام کاربری و رمز عبور را وارد کنید." };
  }
  const user = await db.user.findUnique({ where: { username: uname } });
  if (!user || !verifyPassword(password, user.password)) {
    return { ok: false, message: "نام کاربری یا رمز عبور اشتباه است." };
  }
  await setSessionCookie(user.id);
  return { ok: true };
}
