// POST /api/sync/flush — اجرای یک چرخهٔ همگام‌سازی (فقط روی نسخهٔ محلی/ویندوزی) (ارتقای ۱۰)
// روی سرور ابری SYNC_MODE تعریف نشده → { enabled: false }

import { NextResponse } from "next/server";
import { runSyncCycle, syncConfig, syncStatus } from "@/lib/sync-engine";

export const dynamic = "force-dynamic";

export async function POST() {
  const cfg = syncConfig();
  if (!cfg.enabled) return NextResponse.json({ ok: true, enabled: false });
  try {
    const result = await runSyncCycle();
    const status = await syncStatus();
    return NextResponse.json({ ok: true, cycle: result, ...status, enabled: true });
  } catch (e) {
    const status = await syncStatus().catch(() => ({ enabled: true }));
    return NextResponse.json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      ...status,
      enabled: true,
    });
  }
}
