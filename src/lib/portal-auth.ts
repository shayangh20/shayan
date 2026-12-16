// احراز هویت پورتال مشتریان — نشست‌های دیتابیسی قابل پیگیری و ابطال (ارتقای ۸)
// کوکی فقط یک توکن تصادفی است؛ دیتابیس هش آن را نگه می‌دارد تا:
//   ۱) هر ورود مشتری با دستگاه/آی‌پی/زمان ثبت شود  ۲) خروج از راه دور ممکن باشد
//   ۳) نشستِ بی‌فعالیتِ بیش از ۹۰ روز خودکار منقضی شود

import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { db } from "@/lib/db";
import { deviceLabelFrom, requestMeta } from "@/lib/device";

const COOKIE_NAME = "garageos_portal";
const PORTAL_IDLE_DAYS = 90; // با maxAge کوکی هماهنگ است
const LAST_SEEN_THROTTLE_MS = 60_000;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** ساخت نشست جدید پورتال و ست‌کردن کوکی */
export async function setPortalCookie(accountId: string): Promise<void> {
  const { ip, ua } = await requestMeta();
  const token = randomBytes(32).toString("hex");
  const session = await db.portalSession.create({
    data: {
      accountId,
      tokenHash: sha256(token),
      ip,
      userAgent: ua,
      deviceLabel: deviceLabelFrom(ua),
    },
  });
  // خانه‌سازی: نشست‌های خیلی قدیمیِ همین حساب (بیش از ۱۸۰ روز بی‌فعالیت)
  const houseCutoff = new Date(Date.now() - 180 * 24 * 3600 * 1000);
  await db.portalSession
    .deleteMany({ where: { accountId, lastSeenAt: { lt: houseCutoff } } })
    .catch(() => {});
  const store = await cookies();
  store.set(COOKIE_NAME, `p2.${session.id}.${token}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * PORTAL_IDLE_DAYS,
  });
}

/** خروج مشتری: ابطال نشست فعلی در دیتابیس + پاک‌کردن کوکی */
export async function clearPortalCookie(): Promise<void> {
  try {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (token && token.startsWith("p2.")) {
      const sid = token.split(".")[1];
      if (sid) {
        await db.portalSession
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

/** ابطال یک نشست پورتال با شناسه */
export async function revokePortalSessionById(sessionId: string): Promise<void> {
  await db.portalSession
    .updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } })
    .catch(() => {});
}

/** ابطال همهٔ نشست‌های فعال یک حساب، جز نشست فعلی (تغییر رمز / خروج از بقیه دستگاه‌ها) */
export async function revokeAllPortalSessions(accountId: string, exceptSessionId?: string): Promise<number> {
  const res = await db.portalSession.updateMany({
    where: {
      accountId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

export type SessionPortal = {
  id: string;
  phone: string;
  fullName: string;
  sessionId: string; // نشست فعلی — برای علامت «این دستگاه» و خروج از بقیه
};

/** خواندن حساب مشتری فعلی از کوکی نشست پورتال (توکن → هش → ردیف نشست → حساب) */
export async function getSessionPortal(): Promise<SessionPortal | null> {
  try {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (!token) return null;

    // فرمت قدیمی (پیش از ارتقای ۸) عمداً پذیرفته نمی‌شود — کوکی بی‌حالت قابل ابطال نبود
    if (!token.startsWith("p2.")) return null;
    const [, sid, tok] = token.split(".");
    if (!sid || !tok) return null;

    const row = await db.portalSession.findUnique({ where: { id: sid } });
    if (!row || row.tokenHash !== sha256(tok) || row.revokedAt) return null;
    if (row.lastSeenAt.getTime() < Date.now() - PORTAL_IDLE_DAYS * 24 * 3600 * 1000) {
      return null; // منقضی به دلیل بی‌فعالیت طولانی
    }
    if (Date.now() - row.lastSeenAt.getTime() > LAST_SEEN_THROTTLE_MS) {
      await db.portalSession
        .update({ where: { id: row.id }, data: { lastSeenAt: new Date() } })
        .catch(() => {});
    }

    const account = await db.portalAccount.findUnique({ where: { id: row.accountId } });
    if (!account) return null;
    return {
      id: account.id,
      phone: account.phone,
      fullName: account.fullName,
      sessionId: row.id,
    };
  } catch {
    return null;
  }
}
