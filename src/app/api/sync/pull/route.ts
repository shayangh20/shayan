// POST /api/sync/pull — کشیدن تغییرات ابری بعد از کرسر (ارتقای ۱۰)
// بدنه: { key, cursor } → خروجی: { ok, changes: [{id, entity, entityId, op, payload}], cursor, hasMore }

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { SYNC_PULL_PAGE } from "@/lib/sync-core";
import { authSyncKey, rateLimit, jsonError } from "../_auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { garage, body, error } = await authSyncKey(req);
  if (!garage) return error!;
  if (!rateLimit(garage.syncKey ?? "")) return jsonError("rate limited", 429);

  const cursor = Number(body.cursor) || 0;
  const rows = await db.changeLog.findMany({
    where: { garageId: garage.id, id: { gt: cursor } },
    orderBy: { id: "asc" },
    take: SYNC_PULL_PAGE,
  });
  return NextResponse.json({
    ok: true,
    changes: rows.map((r) => ({
      id: r.id,
      entity: r.entity,
      entityId: r.entityId,
      op: r.op,
      payload: r.payload,
    })),
    cursor: rows.length > 0 ? rows[rows.length - 1].id : cursor,
    hasMore: rows.length === SYNC_PULL_PAGE,
  });
}
