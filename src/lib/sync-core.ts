// هستهٔ مشترک همگام‌سازی — فاز ۱ (ارتقای ۱۰)
// اعمال عملیات‌های ChangeLog روی هر دو سمت:
//  - سرور ابری: مسیر /api/sync/push عملیات‌های نسخهٔ ویندوزی را با این توابع اعمال می‌کند
//  - نسخهٔ محلی: موتور همگام‌سازی تغییرات سرور را با همین توابع اعمال می‌کند
//
// قانون تعارض فاز ۱+: «آخرین نویسنده می‌برد» (LWW بر اساس updatedAt).
// در تساوی: ارسال‌کننده می‌برد (push) / نسخهٔ محلی می‌ماند (pull).
// فاز ۲: باختِ LWW دیگر بی‌صدا نیست — نتیجهٔ CONFLICT برمی‌گردد و در گزارش تعارض پنل می‌نشیند.
// ⚠️ همهٔ نوشتن‌ها باید با «کلاینت پایه» انجام شود، نه کلاینت گسترش‌یافته،
//     تا تغییراتِ رسیده از سرور دوباره در ChangeLog محلی ثبت نشوند (حلقهٔ بی‌پایان).

import { PARENT_FIELD, SYNC_MODELS } from "./sync-log";

export type SyncOp = {
  id?: number; // شناسهٔ ردیف ChangeLog در pull — برای کنارگذاری عملیات مسموم (فاز ۲)
  entity: string;
  entityId: string;
  op: string; // CREATE | UPDATE | UPSERT | DELETE
  payload: string | null;
};

export const SYNC_PULL_PAGE = 300; // حداکثر ردیف ChangeLog در هر pull
export const SYNC_PUSH_PAGE = 150; // حداکثر عملیات در هر push
export const SYNC_SNAPSHOT_PAGE = 100; // حداکثر ردیف در هر صفحهٔ snapshot

/** نام دلیگیت Prisma از نام مدل: Customer → customer، InvoiceItem → invoiceItem */
export function modelProp(entity: string): string | null {
  if (!SYNC_MODELS.has(entity)) return null;
  return entity.charAt(0).toLowerCase() + entity.slice(1);
}

/** فقط فیلدهای اسکالر — کلیدهای رابطه (آبجکت/آرایه) از اسنپ‌شات حذف می‌شوند */
export function sanitizeRow(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  row: Record<string, any>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[k] = v;
    }
  }
  return out;
}

export type ApplyResult = "APPLIED" | "SKIPPED" | "CONFLICT" | "ERROR";
// CONFLICT = باخت LWW: نسخهٔ ورودی قدیمی‌تر بود و نسخهٔ مقصد ماند
// (فاز ۲ — این رخداد در SyncState.conflicts ثبت و در پنل گزارش می‌شود)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function incomingTime(row: Record<string, unknown>): Date | null {
  const v = row.updatedAt;
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * اعمال یک عملیات با LWW. هرگز خطا نمی‌پراند — نتیجه را برمی‌گرداند.
 * @param prisma کلاینت پایه Prisma (بدون اکستنشن دفتر تغییرات)
 * @param tieWins در تساوی updatedAt نسخهٔ ورودی ببرد؟ (push: بله / pull: خیر)
 */
export async function applyOp(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prisma: any,
  input: SyncOp,
  tieWins: boolean
): Promise<ApplyResult> {
  try {
    const model = modelProp(input.entity);
    if (!model) return "ERROR";
    let parsed: unknown = null;
    try {
      parsed = input.payload ? JSON.parse(input.payload) : null;
    } catch {
      return "ERROR";
    }
    if (!parsed || typeof parsed !== "object") return "ERROR";
    const raw = parsed as Record<string, unknown>;
    const row = sanitizeRow(raw);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const delegate = (prisma as any)[model];
    const existing = await delegate.findUnique({ where: { id: input.entityId } });
    const incTime = incomingTime(row);

    if (input.op === "DELETE") {
      if (!existing) return "APPLIED"; // قبلاً حذف شده — بی‌اثر
      const existTime = existing.updatedAt ? new Date(existing.updatedAt) : null;
      // اگر نسخهٔ موجود «جدیدتر از نسخهٔ حذف‌شده» است یعنی بعد از حذف، ویرایش شده — نگه می‌داریم
      if (incTime && existTime && existTime.getTime() > incTime.getTime()) return "CONFLICT";
      await delegate.delete({ where: { id: input.entityId } });
      return "APPLIED";
    }

    // CREATE / UPDATE / UPSERT
    if (!existing) {
      await delegate.create({ data: { ...row, id: input.entityId } });
      return "APPLIED";
    }
    const existTime = existing.updatedAt ? new Date(existing.updatedAt) : null;
    const incNewer =
      !incTime || !existTime ? true : incTime.getTime() > existTime.getTime();
    const tie = !!incTime && !!existTime && incTime.getTime() === existTime.getTime();
    if (incNewer || (tie && tieWins)) {
      await delegate.update({ where: { id: input.entityId }, data: row });
      return "APPLIED";
    }
    return "CONFLICT"; // نسخهٔ مقصد جدیدتر است و می‌ماند
  } catch (e) {
    console.error("sync: applyOp failed", input.entity, input.entityId, input.op, e);
    return "ERROR";
  }
}

/**
 * کنترل محدودهٔ امنیتی push: ردیف باید متعلق به تعمیرگاهِ صاحب کلید باشد.
 * برای جداول فرزند از مقدار کلید والد در خود ردیف، و اگر نبود از ردیف موجود سرور حل می‌شود.
 */
export async function pushScopeCheck(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prisma: any,
  entity: string,
  entityId: string,
  row: Record<string, unknown>
): Promise<{ ok: boolean; reason?: string }> {
  if (typeof row.garageId === "string") {
    return { ok: true, reason: row.garageId }; // مقدار garageId را صدا زننده با شناسهٔ تعمیرگاه مقایسه می‌کند
  }
  const parent = PARENT_FIELD[entity];
  if (parent && typeof row[parent.fk] === "string") {
    const p = await prisma[parent.parent].findUnique({
      where: { id: row[parent.fk] as string },
      select: { garageId: true },
    });
    return p ? { ok: true, reason: p.garageId } : { ok: false, reason: "parent-not-found" };
  }
  // payload حداقلی (مثل DELETE انبوه): از ردیف موجود سرور حل می‌شود
  const model = modelProp(entity);
  if (!model) return { ok: false, reason: "unknown-entity" };
  const existing = await prisma[model].findUnique({ where: { id: entityId } });
  if (!existing) return { ok: true, reason: "noop" }; // ردیفی نیست — حذف بی‌اثر مجاز
  if (typeof existing.garageId === "string") return { ok: true, reason: existing.garageId };
  const parent2 = PARENT_FIELD[entity];
  if (parent2 && existing[parent2.fk]) {
    const p = await prisma[parent2.parent].findUnique({
      where: { id: existing[parent2.fk] },
      select: { garageId: true },
    });
    return p ? { ok: true, reason: p.garageId } : { ok: false, reason: "parent-not-found" };
  }
  return { ok: false, reason: "scope-unresolvable" };
}
