// مسیرهای همگام‌سازی سرور — فاز ۱ (ارتقای ۱۰)
// احراز: کلید همگام‌سازی تعمیرگاه (Garage.syncKey) — ساخته‌شده در تنظیمات تعمیرگاه

import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "crypto";
import { db } from "@/lib/db";
import type { Garage } from "@prisma/client";

export type SyncAuth = { ok: true; garage: Garage } | { ok: false; res: NextResponse };

export function jsonError(message: string, status: number): NextResponse {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** بررسی کلید همگام‌سازی بدنهٔ درخواست (مقایسهٔ زمان-ثابت روی هش) */
export async function authSyncKey(req: NextRequest): Promise<{
  garage: Garage | null;
  body: Record<string, unknown>;
  error?: NextResponse;
}> {
  // بدنه فقط همین‌جا خوانده می‌شود و به مسیر برگردانده می‌شود — خواندن دوم به خطا می‌خورد
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return { garage: null, body: {}, error: jsonError("bad json", 400) };
  }
  const key = typeof body.key === "string" ? body.key.trim() : "";
  if (!key || key.length > 200) {
    return { garage: null, body, error: jsonError("unauthorized", 403) };
  }
  const garage = await db.garage.findUnique({ where: { syncKey: key } });
  if (!garage?.syncKey) return { garage: null, body, error: jsonError("unauthorized", 403) };
  const a = createHash("sha256").update(key).digest();
  const b = createHash("sha256").update(garage.syncKey).digest();
  if (!timingSafeEqual(a, b)) return { garage: null, body, error: jsonError("unauthorized", 403) };
  return { garage, body };
}

/** محدودکنندهٔ سرعت ساده در حافظه: حداکثر ۶۰ درخواست دقیقه‌ای برای هر کلید */
const g = globalThis as unknown as {
  __syncRate?: { hash: string; windowStart: number; count: number };
};
export function rateLimit(key: string): boolean {
  const hash = createHash("sha256").update(key).digest("hex");
  const now = Date.now();
  const r = g.__syncRate;
  if (!r || r.hash !== hash || now - r.windowStart > 60_000) {
    g.__syncRate = { hash, windowStart: now, count: 1 };
    return true;
  }
  r.count++;
  return r.count <= 60;
}
