"use server";

/**
 * عملیات سروری پورتال مشتریان — نشست‌ها و امنیت (ارتقای ۸)
 * هر مشتری فقط نشست‌های خودش را می‌بیند و می‌بندد (حساب‌های پورتال فردی هستند).
 */

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  getSessionPortal,
  revokeAllPortalSessions,
  revokePortalSessionById,
} from "@/lib/portal-auth";
import { verifyPassword, hashPassword } from "@/lib/password";
import type { SessionRowDTO } from "@/lib/types";

export type ActionResult = { ok: boolean; message?: string };

function refresh() {
  revalidatePath("/");
}

const PORTAL_IDLE_DAYS = 90;

function statusOf(row: { revokedAt: Date | null; lastSeenAt: Date }): SessionRowDTO["status"] {
  if (row.revokedAt) return "REVOKED";
  if (row.lastSeenAt.getTime() < Date.now() - PORTAL_IDLE_DAYS * 24 * 3600 * 1000) return "EXPIRED";
  return "ACTIVE";
}

/** فهرست نشست‌های مشتریِ فعلی با وضعیت و علامت «این دستگاه» */
export async function listPortalSessions(): Promise<ActionResult & { sessions?: SessionRowDTO[] }> {
  try {
    const me = await getSessionPortal();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const rows = await db.portalSession.findMany({
      where: { accountId: me.id },
      orderBy: { lastSeenAt: "desc" },
      take: 30,
    });
    const sessions: SessionRowDTO[] = rows.map((r) => ({
      id: r.id,
      userId: me.id,
      userName: me.fullName,
      role: "CUSTOMER",
      deviceLabel: r.deviceLabel,
      ip: r.ip,
      userAgent: r.userAgent,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      status: statusOf(r),
      isCurrent: r.id === me.sessionId,
    }));
    return { ok: true, sessions };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت نشست‌ها: " + String(error) };
  }
}

/** خروج از راه دور یک نشست (دستگاه مشخص) */
export async function revokePortalSessionAction(sessionId: string): Promise<ActionResult> {
  try {
    const me = await getSessionPortal();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const row = await db.portalSession.findUnique({ where: { id: sessionId } });
    if (!row || row.accountId !== me.id) return { ok: false, message: "نشست پیدا نشد." };
    if (row.revokedAt) return { ok: false, message: "این نشست قبلاً بسته شده است." };
    await revokePortalSessionById(sessionId);
    refresh();
    return {
      ok: true,
      message:
        sessionId === me.sessionId
          ? "نشست همین دستگاه بسته شد؛ از پورتال خارج شدید."
          : "دستگاه از حساب شما خارج شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در بستن نشست: " + String(error) };
  }
}

/** خروج از همهٔ دستگاه‌های دیگرِ خودم */
export async function revokeMyOtherPortalSessions(): Promise<ActionResult> {
  try {
    const me = await getSessionPortal();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const count = await revokeAllPortalSessions(me.id, me.sessionId);
    refresh();
    return {
      ok: true,
      message:
        count > 0
          ? `${count.toLocaleString("fa-IR")} دستگاه دیگر از حساب شما خارج شد.`
          : "نشست فعال دیگری ندارید.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در بستن نشست‌ها: " + String(error) };
  }
}

/** تغییر رمز توسط خود مشتری — با رمز فعلی + بستن نشست‌های دیگر دستگاه‌ها */
export async function portalChangePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ActionResult> {
  try {
    const me = await getSessionPortal();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const current = (input.currentPassword ?? "").trim();
    const next = (input.newPassword ?? "").trim();
    if (!current || !next) return { ok: false, message: "رمز فعلی و رمز جدید را وارد کنید." };
    if (next.length < 6) return { ok: false, message: "رمز جدید حداقل ۶ کاراکتر باشد." };
    const account = await db.portalAccount.findUnique({ where: { id: me.id } });
    if (!account || !verifyPassword(current, account.passwordHash)) {
      return { ok: false, message: "رمز فعلی اشتباه است." };
    }
    if (verifyPassword(next, account.passwordHash)) {
      return { ok: false, message: "رمز جدید نباید با رمز فعلی یکسان باشد." };
    }
    await db.portalAccount.update({
      where: { id: me.id },
      data: { passwordHash: hashPassword(next) },
    });
    const closed = await revokeAllPortalSessions(me.id, me.sessionId);
    refresh();
    return {
      ok: true,
      message:
        "رمز عوض شد." +
        (closed > 0 ? ` ${closed.toLocaleString("fa-IR")} نشست دستگاه‌های دیگر هم بسته شد.` : ""),
    };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر رمز: " + String(error) };
  }
}
