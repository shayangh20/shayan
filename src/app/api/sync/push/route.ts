// POST /api/sync/push — اعمال عملیات‌های نسخهٔ ویندوزی روی سرور (ارتقای ۱۰ + فاز ۲)
// بدنه: { key, ops: [{localLogId, entity, entityId, op, payload}] }
// خروجی: { ok, results: ["APPLIED"|"CONFLICT"|"ERROR"|...] } — هم‌تراز با آرایهٔ ورودی
// امنیت: هر عملیات قبل از اعمال، از نظر تعلق به تعمیرگاهِ صاحب کلید چک می‌شود؛
// ردیف متعلق به تعمیرگاه دیگر = خطا و توقف (کرسر کلاینت پیش نمی‌رود).
//
// فاز ۲: اعمال با «کلاینت پایه» انجام می‌شود (بدون اکستنشن دفتر تغییرات) و بعد از
// هر APPLIED، همین مسیر یک ردیف ChangeLog با اسنپ‌شاتِ اعمال‌شده ثبت می‌کند تا
// دستگاه‌های دیگر در ادامه بتوانند pull کنند. فرستندهٔ اصلی همان‌ها را در pull بعدی
// به‌صورت «تساوی → باختِ بی‌اثر» می‌بیند و حلقه‌ای شکل نمی‌گیرد.
// CONFLICT = باخت LWW فرستنده (سرور نسخهٔ جدیدتری داشت) — کرسر کلاینت جلو می‌رود
// و موتور محلی آن را در گزارش تعارض پنل ثبت می‌کند.

import { NextRequest, NextResponse } from "next/server";
import { db, baseClient } from "@/lib/db";
import {
  applyOp,
  pushScopeCheck,
  modelProp,
  SYNC_PUSH_PAGE,
} from "@/lib/sync-core";
import { authSyncKey, rateLimit, jsonError } from "../_auth";

export const dynamic = "force-dynamic";

type IncomingOp = {
  localLogId?: unknown;
  entity?: unknown;
  entityId?: unknown;
  op?: unknown;
  payload?: unknown;
};

export async function POST(req: NextRequest) {
  const { garage, body, error } = await authSyncKey(req);
  if (!garage) return error!;
  if (!rateLimit(garage.syncKey ?? "")) return jsonError("rate limited", 429);

  const gid = garage.id;
  const rawOps = Array.isArray(body.ops) ? (body.ops as IncomingOp[]) : [];
  if (rawOps.length === 0) return NextResponse.json({ ok: true, results: [] });
  if (rawOps.length > SYNC_PUSH_PAGE) return jsonError("too many ops", 400);

  const results: string[] = [];
  for (const o of rawOps) {
    const entity = typeof o.entity === "string" ? o.entity : "";
    const entityId = typeof o.entityId === "string" ? o.entityId : "";
    const op = typeof o.op === "string" ? o.op : "";
    const payload = typeof o.payload === "string" ? o.payload : null;
    if (!modelProp(entity) || !entityId || !["CREATE", "UPDATE", "UPSERT", "DELETE"].includes(op)) {
      results.push("ERROR");
      break;
    }
    let row: Record<string, unknown> = {};
    try {
      row = payload ? (JSON.parse(payload) as Record<string, unknown>) : {};
    } catch {
      results.push("ERROR");
      break;
    }

    // کنترل محدوده: ردیف باید متعلق به تعمیرگاهِ صاحب کلید باشد
    const scope = await pushScopeCheck(db, entity, entityId, row);
    // reason = شناسهٔ تعمیرگاهِ حل‌شده، یا "noop" (حذفِ ردیفی که وجود ندارد)
    if (!scope.ok || (scope.reason !== "noop" && scope.reason !== gid)) {
      results.push("ERROR");
      break;
    }

    // آیا ردیف از قبل روی سرور هست؟ (برای برچسب CREATE/UPDATE دفتر تغییرات)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const delegate = (baseClient as any)[modelProp(entity)!];
    const existed = !!(await delegate.findUnique({
      where: { id: entityId },
      select: { id: true },
    }));

    // اعمال با کلاینت پایه — اکستنشن در مسیر اعمال دخالت نمی‌کند
    const applied = await applyOp(baseClient, { entity, entityId, op, payload }, true);
    if (applied === "ERROR") break; // کرسر کلاینت پیش نمی‌رود؛ چرخهٔ بعد تلاش می‌کند

    if (applied === "APPLIED") {
      // ثبت در دفتر تغییرات سرور برای دستگاه‌های دیگر
      try {
        await db.changeLog.create({
          data: {
            garageId: gid,
            entity,
            entityId,
            op: op === "DELETE" || existed ? (op === "DELETE" ? "DELETE" : "UPDATE") : "CREATE",
            payload,
          },
        });
      } catch (e) {
        console.error("sync/push: ChangeLog record failed", entity, entityId, e);
      }
    }
    results.push(applied);
  }

  return NextResponse.json({ ok: true, results });
}
