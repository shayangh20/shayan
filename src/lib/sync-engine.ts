// موتور همگام‌سازی نسخهٔ محلی/ویندوزی — فاز ۱ (ارتقای ۱۰) + فاز ۲ (ارتقای ۱۱)
// فقط وقتی فعال است که SYNC_MODE=local و SYNC_SERVER_URL و SYNC_KEY ست شده باشند.
// هر چرخه:
//   ۱) اگر دریافت اولیه انجام نشده: snapshot کامل جدول‌های همگام‌سازی از سرور (ترتیبی: والد قبل از فرزند)
//   ۲) pull: ردیف‌های ChangeLog سرور بعد از کرسر → اعمال با کلاینت پایه (بدون ثبت در دفتر محلی)
//   ۳) push: ردیف‌های ChangeLog محلی بعد از کرسر → ارسال به سرور → پیشبرد کرسر تا آخرین عملیات سالم
// وضعیت هر چرخه در SyncState ثبت می‌شود؛ گزارش وضعیت و تعارض در پنل نشان داده می‌شود.
//
// قانون تعارض: LWW — فاز ۲ دیگر باخت را بی‌صدا رد نمی‌کند:
//   - push با CONFLICT (سرور نسخهٔ جدیدتری داشت) → ثبت در گزارش تعارض + پیشبرد کرسر
//   - pull که روی ردیفِ دارای تغییرِ ارسال‌نشدهٔ محلی بنشیند → ثبت در گزارش تعارض
//   - عملیاتِ همیشه‌شکست‌خورده («مسموم») بعد از ۵ چرخهٔ پیاپی کنار گذاشته و ثبت می‌شود
//     تا صف برای همیشه قفل نشود؛ مقدارش در دفتر محلی باقی می‌ماند (قابل بازیابی دستی).

import { baseClient } from "@/lib/db";
import { SYNC_MODELS } from "@/lib/sync-log";
import { applyOp, SYNC_PULL_PAGE, SYNC_PUSH_PAGE, type SyncOp } from "@/lib/sync-core";
import type { SyncState } from "@prisma/client";

export type SyncConfig = { enabled: boolean; serverUrl: string; key: string };

export function syncConfig(): SyncConfig {
  const enabled =
    process.env.SYNC_MODE === "local" &&
    !!process.env.SYNC_SERVER_URL &&
    !!process.env.SYNC_KEY;
  return {
    enabled,
    serverUrl: (process.env.SYNC_SERVER_URL ?? "").replace(/\/+$/, ""),
    key: process.env.SYNC_KEY ?? "",
  };
}

/** ترتیب snapshot: هر جدول بعد از والدینش */
const SNAPSHOT_ORDER = [
  "Customer",
  "Vehicle",
  "Intake",
  "InvoiceItem",
  "IntakePayment",
  "InvoiceFile",
  "Photo",
  "Part",
  "PurchaseInvoice",
  "PurchaseItem",
  "PurchaseFile",
  "StockMovement",
  "Booking",
];

/** حداکثر چرخهٔ پیاپیِ شکست قبل از کنار گذاشتن یک عملیات مسموم */
const DEAD_LETTER_AFTER = 5;
/** حداکثر تعارض نگه‌داشته‌شده در گزارش */
const CONFLICTS_KEEP = 20;

export type ConflictEntry = {
  t: string; // زمان ثبت ISO
  dir: "push" | "pull" | "dead-letter";
  entity: string;
  entityId: string;
  note: string;
};

function parseConflicts(raw: string | null): ConflictEntry[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as ConflictEntry[]) : [];
  } catch {
    return [];
  }
}

async function recordConflict(
  stateId: string,
  currentRaw: string | null,
  entry: Omit<ConflictEntry, "t">
): Promise<ConflictEntry[]> {
  const list = parseConflicts(currentRaw);
  list.unshift({ t: new Date().toISOString(), ...entry });
  const kept = list.slice(0, CONFLICTS_KEEP);
  await baseClient.syncState
    .update({ where: { id: stateId }, data: { conflicts: JSON.stringify(kept) } })
    .catch(() => {});
  return kept;
}

async function post(
  cfg: SyncConfig,
  path: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(`${cfg.serverUrl}/api/sync/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: cfg.key, ...body }),
  });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !json || json.ok === false) {
    throw new Error(`sync ${path} → HTTP ${res.status}: ${JSON.stringify(json)?.slice(0, 200)}`);
  }
  return json;
}

async function setLastError(garageId: string, stateId: string, message: string | null) {
  await baseClient.syncState
    .update({
      where: { id: stateId },
      data: {
        lastError: message ? message.slice(0, 500) : null,
        ...(message ? {} : { lastSyncAt: new Date() }),
      },
    })
    .catch(() => {});
}

// قفل ضد-اجرای موازی (چند تب هم‌زمان flush نزنند)
const g = globalThis as unknown as { __syncBusy?: boolean };

export type CycleResult = {
  pulled: number;
  pushed: number;
  snapshotDone: boolean;
  conflicts: number;
  note?: string;
};

export async function runSyncCycle(): Promise<CycleResult> {
  const cfg = syncConfig();
  if (!cfg.enabled) throw new Error("sync disabled");
  if (g.__syncBusy) return { pulled: 0, pushed: 0, snapshotDone: false, conflicts: 0, note: "busy" };
  g.__syncBusy = true;
  try {
    return await cycle(cfg);
  } finally {
    g.__syncBusy = false;
  }
}

async function cycle(cfg: SyncConfig): Promise<CycleResult> {
  const garage = await baseClient.garage.findFirst({ orderBy: { createdAt: "asc" } });
  if (!garage) throw new Error("no garage in local database");

  const found = await baseClient.syncState.findUnique({ where: { garageId: garage.id } });
  let state: SyncState = found ?? (await baseClient.syncState.create({ data: { garageId: garage.id } }));
  const stateId = state.id;
  let pulled = 0;
  let pushed = 0;
  let conflictCount = 0;
  let note: string | undefined;

  try {
    // ---------- ۱) snapshot اولیه ----------
    if (!state.snapshotDone) {
      for (const entity of SNAPSHOT_ORDER) {
        if (!SYNC_MODELS.has(entity)) continue;
        let afterId: string | null = null;
        for (;;) {
          const res = await post(cfg, "snapshot", { entity, afterId });
          const rows = (res.rows as string[] | undefined) ?? [];
          for (const payload of rows) {
            const rowId = (JSON.parse(payload) as { id?: string }).id;
            if (!rowId) continue;
            const r = await applyOp(
              baseClient,
              { entity, entityId: rowId, op: "UPSERT", payload },
              true
            );
            if (r === "ERROR") throw new Error(`snapshot apply failed for ${entity} ${rowId}`);
          }
          pulled += rows.length;
          afterId = (res.nextAfterId as string | null) ?? null;
          if (!res.hasMore) break;
        }
      }
      await baseClient.syncState.update({ where: { id: stateId }, data: { snapshotDone: true } });
      state = { ...state, snapshotDone: true };
    }

    // ---------- ۲) pull تغییرات سرور ----------
    for (;;) {
      const res = await post(cfg, "pull", { cursor: state.lastPullCursor });
      const changes = (res.changes as SyncOp[] | undefined) ?? [];
      let threw = false;
      for (const change of changes) {
        const r = await applyOp(baseClient, change, false);
        if (r === "ERROR") {
          // فاز ۲: عملیات مسمومِ pull بعد از ۵ چرخهٔ پیاپی کنار گذاشته می‌شود
          const streak = state.pullFailStreak + 1;
          if (streak >= DEAD_LETTER_AFTER && typeof change.id === "number") {
            await baseClient.syncState.update({
              where: { id: stateId },
              data: { lastPullCursor: change.id, pullFailStreak: 0 },
            });
            state = { ...state, lastPullCursor: change.id, pullFailStreak: 0 };
            await recordConflict(stateId, state.conflicts, {
              dir: "dead-letter",
              entity: change.entity,
              entityId: change.entityId,
              note: "تغییری از سرور پس از ۵ تلاش ناموفق کنار گذاشته شد",
            });
            continue;
          }
          await baseClient.syncState.update({
            where: { id: stateId },
            data: { pullFailStreak: streak },
          });
          state = { ...state, pullFailStreak: streak };
          threw = true;
          break;
        }
        // بازنشانی شمارش شکست بعد از هر اعمال سالم
        if (state.pullFailStreak !== 0) {
          await baseClient.syncState.update({
            where: { id: stateId },
            data: { pullFailStreak: 0 },
          });
          state = { ...state, pullFailStreak: 0 };
        }
        if (r === "APPLIED") {
          pulled++;
          // فاز ۲: اگر همین ردیف تغییرِ ارسال‌نشدهٔ محلی هم داشت → تعارض ثبت می‌شود
          const pending = await baseClient.changeLog.count({
            where: {
              garageId: garage.id,
              entity: change.entity,
              entityId: change.entityId,
              id: { gt: state.lastPushCursor },
            },
          });
          if (pending > 0) {
            state.conflicts = JSON.stringify(
              await recordConflict(stateId, state.conflicts, {
                dir: "pull",
                entity: change.entity,
                entityId: change.entityId,
                note: "نسخهٔ سرور روی تغییرِ هنوز ارسال‌نشدهٔ محلی نشست (نسخهٔ جدیدتر برد)",
              })
            );
            conflictCount++;
          }
        }
      }
      const newCursor = typeof res.cursor === "number" ? res.cursor : state.lastPullCursor;
      if (newCursor !== state.lastPullCursor) {
        await baseClient.syncState.update({
          where: { id: stateId },
          data: { lastPullCursor: newCursor },
        });
        state = { ...state, lastPullCursor: newCursor };
      }
      if (threw) throw new Error("pull apply failed — تلاش دوباره در چرخهٔ بعد");
      if (!res.hasMore) break;
    }

    // ---------- ۳) push تغییرات محلی ----------
    for (;;) {
      const rows = await baseClient.changeLog.findMany({
        where: { garageId: garage.id, id: { gt: state.lastPushCursor } },
        orderBy: { id: "asc" },
        take: SYNC_PUSH_PAGE,
      });
      if (rows.length === 0) break;
      const ops = rows.map((r) => ({
        localLogId: r.id,
        entity: r.entity,
        entityId: r.entityId,
        op: r.op,
        payload: r.payload,
      }));
      const res = await post(cfg, "push", { ops });
      const results = (res.results as string[] | undefined) ?? [];
      // پیشبرد کرسر فقط تا آخرین عملیاتِ سالمِ پیوسته — خطا = تلاش دوباره یا کنارگذاری پس از ۵ بار
      let okUntil = 0;
      while (okUntil < results.length && results[okUntil] !== "ERROR") okUntil++;

      for (let i = 0; i < okUntil; i++) {
        if (results[i] === "CONFLICT") {
          // فاز ۲: باخت LWW فرستنده — ثبت در گزارش تعارض
          state.conflicts = JSON.stringify(
            await recordConflict(stateId, state.conflicts, {
              dir: "push",
              entity: ops[i].entity,
              entityId: ops[i].entityId,
              note: "نسخهٔ سرور جدیدتر بود و روی تغییر محلی غالب شد",
            })
          );
          conflictCount++;
        }
      }
      pushed += okUntil;

      if (okUntil === ops.length) {
        // همه سالم — بازنشانی شمارش شکست و پیشبرد کرسر
        const upd: Partial<SyncState> = { lastPushCursor: ops[okUntil - 1].localLogId };
        if (state.pushFailStreak !== 0) upd.pushFailStreak = 0;
        await baseClient.syncState.update({ where: { id: stateId }, data: upd });
        state = { ...state, ...upd } as SyncState;
        continue;
      }

      if (okUntil > 0) {
        // بخش اول سالم — کرسر تا آخرین سالم
        await baseClient.syncState.update({
          where: { id: stateId },
          data: { lastPushCursor: ops[okUntil - 1].localLogId },
        });
        state = { ...state, lastPushCursor: ops[okUntil - 1].localLogId };
      }
      const stuck = ops[okUntil]; // اولین عملیاتِ خطاخورده
      const streak = state.pushFailStreak + 1;
      if (streak >= DEAD_LETTER_AFTER) {
        await baseClient.syncState.update({
          where: { id: stateId },
          data: { lastPushCursor: stuck.localLogId, pushFailStreak: 0 },
        });
        state = { ...state, lastPushCursor: stuck.localLogId, pushFailStreak: 0 };
        await recordConflict(stateId, state.conflicts, {
          dir: "dead-letter",
          entity: stuck.entity,
          entityId: stuck.entityId,
          note: "عملیاتی پس از ۵ تلاش ناموفق از صف کنار گذاشته شد (در دفتر محلی باقی است)",
        });
        continue; // بقیهٔ صف در همین چرخه پیش می‌رود
      }
      await baseClient.syncState.update({
        where: { id: stateId },
        data: { pushFailStreak: streak },
      });
      state = { ...state, pushFailStreak: streak };
      note = "partial-push";
      break;
    }

    await setLastError(garage.id, stateId, null);
    return { pulled, pushed, snapshotDone: state.snapshotDone, conflicts: conflictCount, note };
  } catch (e) {
    await setLastError(garage.id, stateId, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** وضعیت برای UI (بدون افشای کلید) */
export async function syncStatus(): Promise<{
  enabled: boolean;
  snapshotDone?: boolean;
  lastSyncAt?: string | null;
  lastError?: string | null;
  pendingPush?: number;
  conflicts?: ConflictEntry[];
}> {
  const cfg = syncConfig();
  if (!cfg.enabled) return { enabled: false };
  const garage = await baseClient.garage.findFirst({ orderBy: { createdAt: "asc" } });
  if (!garage) return { enabled: true };
  const state = await baseClient.syncState.findUnique({ where: { garageId: garage.id } });
  const pending = state
    ? await baseClient.changeLog.count({
        where: { garageId: garage.id, id: { gt: state.lastPushCursor } },
      })
    : 0;
  return {
    enabled: true,
    snapshotDone: state?.snapshotDone ?? false,
    lastSyncAt: state?.lastSyncAt?.toISOString() ?? null,
    lastError: state?.lastError ?? null,
    pendingPush: pending,
    conflicts: parseConflicts(state?.conflicts ?? null).slice(0, 5),
  };
}
