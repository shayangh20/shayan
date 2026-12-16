"use server";

/**
 * عملیات سروری MyGarage — نشست‌ها و امنیت ورود (ارتقای ۷)
 * فهرست دستگاه‌های واردشده به حساب تعمیرگاه + خروج از راه دور.
 * قوانین دسترسی:
 *  - مدیر تعمیرگاه (GARAGE_ADMIN): نشست‌های همهٔ کاربران تعمیرگاه را می‌بیند و می‌بندد
 *  - کارمند (STAFF): فقط نشست‌های خودش را می‌بیند و می‌بندد
 *  - هر کاربر می‌تواند نشست‌های دیگرِ خودش را یکجا ببندد
 */

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  getSessionUser,
  revokeAllSessionsOfUser,
  revokeSessionById,
} from "@/lib/auth";
import type { SessionRowDTO } from "@/lib/types";

export type ActionResult = { ok: boolean; message?: string };

function refresh() {
  revalidatePath("/");
}

const SESSION_IDLE_DAYS = 30;

function statusOf(row: { revokedAt: Date | null; lastSeenAt: Date }): SessionRowDTO["status"] {
  if (row.revokedAt) return "REVOKED";
  if (row.lastSeenAt.getTime() < Date.now() - SESSION_IDLE_DAYS * 24 * 3600 * 1000) return "EXPIRED";
  return "ACTIVE";
}

/** فهرست نشست‌ها با وضعیت و علامت «این دستگاه» */
export async function listGarageSessions(): Promise<
  ActionResult & { sessions?: SessionRowDTO[]; scope?: "ALL_GARAGE" | "OWN_ONLY" }
> {
  try {
    const me = await getSessionUser();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const isAdmin = me.role === "GARAGE_ADMIN" && !!me.garageId;
    const rows = await db.userSession.findMany({
      where: isAdmin && me.garageId ? { user: { garageId: me.garageId } } : { userId: me.id },
      orderBy: { lastSeenAt: "desc" },
      take: 60,
      include: { user: { select: { fullName: true, role: true } } },
    });
    const sessions: SessionRowDTO[] = rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      userName: r.user.fullName,
      role: r.user.role,
      deviceLabel: r.deviceLabel,
      ip: r.ip,
      userAgent: r.userAgent,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      status: statusOf(r),
      isCurrent: r.id === me.sessionId,
    }));
    return { ok: true, sessions, scope: isAdmin ? "ALL_GARAGE" : "OWN_ONLY" };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت نشست‌ها: " + String(error) };
  }
}

/** خروج از راه دور یک نشست (دستگاه مشخص) */
export async function revokeSessionAction(sessionId: string): Promise<ActionResult> {
  try {
    const me = await getSessionUser();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const row = await db.userSession.findUnique({
      where: { id: sessionId },
      include: { user: { select: { id: true, fullName: true, garageId: true } } },
    });
    if (!row) return { ok: false, message: "نشست پیدا نشد." };
    const isAdmin = me.role === "GARAGE_ADMIN" && !!me.garageId;
    const allowed = row.userId === me.id || (isAdmin && row.user.garageId === me.garageId);
    if (!allowed) return { ok: false, message: "اجازهٔ بستن این نشست را ندارید." };
    if (row.revokedAt) return { ok: false, message: "این نشست قبلاً بسته شده است." };
    await revokeSessionById(sessionId);
    refresh();
    const who = row.userId === me.id ? "" : ` (${row.user.fullName})`;
    return {
      ok: true,
      message:
        sessionId === me.sessionId
          ? "نشست همین دستگاه بسته شد؛ از پنل خارج شدید."
          : `دستگاه${who} از حساب خارج شد.`,
    };
  } catch (error) {
    return { ok: false, message: "خطا در بستن نشست: " + String(error) };
  }
}

/** خروج از همهٔ دستگاه‌های دیگرِ خودم */
export async function revokeMyOtherSessions(): Promise<ActionResult> {
  try {
    const me = await getSessionUser();
    if (!me) return { ok: false, message: "دسترسی غیرمجاز." };
    const count = await revokeAllSessionsOfUser(me.id, me.sessionId);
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

/** بستن همهٔ نشست‌های فعال تعمیرگاه (مخصوص مدیر — موبایل گم‌شده و...) — خود مدیر هم خارج می‌شود */
export async function revokeAllGarageSessions(): Promise<ActionResult> {
  try {
    const me = await getSessionUser();
    if (!me || !me.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (me.role !== "GARAGE_ADMIN") return { ok: false, message: "فقط مدیر تعمیرگاه دسترسی دارد." };
    const rows = await db.userSession.findMany({
      where: { user: { garageId: me.garageId }, revokedAt: null },
      select: { id: true },
    });
    for (const r of rows) {
      await revokeSessionById(r.id);
    }
    refresh();
    return {
      ok: true,
      message: `${rows.length.toLocaleString("fa-IR")} نشست فعال تعمیرگاه بسته شد — همه باید دوباره وارد شوند (شما هم).`,
    };
  } catch (error) {
    return { ok: false, message: "خطا در بستن نشست‌ها: " + String(error) };
  }
}
