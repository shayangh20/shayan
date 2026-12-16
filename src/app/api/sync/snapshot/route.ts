// POST /api/sync/snapshot — صفحه‌بندی وضعیت فعلی هر جدول برای دریافت اولیه (ارتقای ۱۰)
// بدنه: { key, entity, afterId? } → خروجی: { ok, rows: [payload...], nextAfterId, hasMore }
// عکس‌ها سنگین‌ترند (base64 کامل) — صفحهٔ کوچک‌تر دارند.

import { NextRequest, NextResponse } from "next/server";
import { baseClient } from "@/lib/db";
import { modelProp, SYNC_SNAPSHOT_PAGE } from "@/lib/sync-core";
import { PARENT_FIELD } from "@/lib/sync-log";
import { authSyncKey, rateLimit, jsonError } from "../_auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { garage, body, error } = await authSyncKey(req);
  if (!garage) return error!;
  if (!rateLimit(garage.syncKey ?? "")) return jsonError("rate limited", 429);

  const entity = typeof body.entity === "string" ? body.entity : "";
  const prop = modelProp(entity);
  if (!prop) return jsonError("unknown entity", 400);
  const afterId = typeof body.afterId === "string" && body.afterId ? body.afterId : null;

  // کلاینت پایه: حذف‌شده‌های نرم هم باید در دریافت اولیه منتشر شوند (فاز ۲)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const delegate = (baseClient as any)[prop];
  const parent = PARENT_FIELD[entity];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  // فیلتر تو در تو با «نام فیلد رابطه» — گاهی با نام دلیگیت والد فرق دارد (مثل PurchaseItem.invoice)
  const where: any = parent
    ? { [parent.rel]: { garageId: garage.id } }
    : { garageId: garage.id };

  const take = entity === "Photo" ? 5 : SYNC_SNAPSHOT_PAGE;
  const rows = await delegate.findMany({
    where,
    orderBy: { id: "asc" },
    take,
    ...(afterId ? { skip: 1, cursor: { id: afterId } } : {}),
  });

  return NextResponse.json({
    ok: true,
    rows: rows.map((r: unknown) => JSON.stringify(r)),
    nextAfterId: rows.length > 0 ? (rows[rows.length - 1] as { id: string }).id : null,
    hasMore: rows.length === take,
  });
}
