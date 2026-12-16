// GET /api/sync/status — وضعیت همگام‌سازی برای UI (ارتقای ۱۰)
// روی ابر: { enabled: false } — کامپوننت وضعیت خاموش می‌شود.

import { NextResponse } from "next/server";
import { syncConfig, syncStatus } from "@/lib/sync-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = syncConfig();
  if (!cfg.enabled) return NextResponse.json({ enabled: false });
  try {
    const status = await syncStatus();
    return NextResponse.json({ ok: true, ...status });
  } catch {
    return NextResponse.json({ enabled: true, lastError: "خطا در خواندن وضعیت" });
  }
}
