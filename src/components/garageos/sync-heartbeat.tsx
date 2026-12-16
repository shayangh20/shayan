"use client";

// نبض همگام‌سازی — فاز ۱ + فاز ۲ (ارتقای ۱۰ و ۱۱)
// روی سرور ابری: /api/sync/status می‌گوید enabled=false → هیچ‌چیز رندر نمی‌شود.
// روی نسخهٔ محلی/ویندوزی: نقطهٔ کوچک پایین صفحه وضعیت را نشان می‌دهد و هر ۲۰ ثانیه
// (و با بازگشت به تب) یک چرخهٔ همگام‌سازی می‌زند. با کلیک روی نقطه، کارت وضعیت باز
// می‌شود: زمان آخرین همگام‌سازی، صف ارسال، خطاها، گزارش تعارض و دکمهٔ همگام‌سازی دستی.

import { useEffect, useState } from "react";

type ConflictEntry = { t: string; dir: "push" | "pull" | "dead-letter"; entity: string; entityId: string; note: string };
type Status = {
  enabled: boolean;
  snapshotDone?: boolean;
  lastSyncAt?: string | null;
  lastError?: string | null;
  pendingPush?: number;
  conflicts?: ConflictEntry[];
};

const FA_ENTITY: Record<string, string> = {
  Customer: "مشتری", Vehicle: "خودرو", Intake: "پذیرش", InvoiceItem: "قلم فاکتور",
  IntakePayment: "پرداخت", InvoiceFile: "فایل فاکتور", Photo: "عکس", Part: "قطعه",
  PurchaseInvoice: "فاکتور خرید", PurchaseItem: "قلم خرید", PurchaseFile: "فایل خرید",
  StockMovement: "گردش انبار", Booking: "نوبت",
};
const FA_DIR: Record<string, string> = {
  push: "ارسال", pull: "دریافت", "dead-letter": "کنارگذاشته",
};

export default function SyncHeartbeat() {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function flush() {
      try {
        const res = await fetch("/api/sync/flush", { method: "POST" });
        const json = (await res.json()) as Status & { ok?: boolean };
        if (alive) setStatus({ ...json, enabled: true });
      } catch {
        if (alive) setStatus((s) => (s ? { ...s, lastError: "اتصال به سرور برقرار نشد" } : s));
      }
    }

    async function onVisible() {
      if (document.visibilityState === "visible") flush();
    }

    async function boot() {
      try {
        const res = await fetch("/api/sync/status");
        const json = (await res.json()) as Status;
        if (!alive) return;
        setStatus(json);
        if (json.enabled) {
          timer = setInterval(flush, 20_000);
          document.addEventListener("visibilitychange", onVisible);
        }
      } catch {
        /* اتصال اولیه ناموفق — بی‌صدا */
      }
    }

    boot();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!status?.enabled) return null;

  const ok = !status.lastError;
  const pending = status.pendingPush ?? 0;
  const conflicts = status.conflicts ?? [];

  async function manualFlush() {
    setManualBusy(true);
    try {
      const res = await fetch("/api/sync/flush", { method: "POST" });
      const json = (await res.json()) as Status;
      setStatus({ ...json, enabled: true });
    } catch {
      setStatus((s) => (s ? { ...s, lastError: "اتصال به سرور برقرار نشد" } : s));
    }
    setManualBusy(false);
  }

  return (
    <div className="fixed bottom-3 left-3 z-50" dir="rtl">
      {open && (
        <div className="mb-2 w-80 max-w-[90vw] rounded-xl border bg-white p-3 shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-stone-700">وضعیت همگام‌سازی</p>
            <button
              onClick={() => setOpen(false)}
              className="text-xs text-stone-400 hover:text-stone-600"
              aria-label="بستن"
            >
              ✕
            </button>
          </div>

          <div className="mt-2 space-y-1 text-xs leading-5 text-stone-600">
            <p>
              آخرین همگام‌سازی موفق:{" "}
              <span className="font-medium text-stone-800">
                {status.lastSyncAt
                  ? new Date(status.lastSyncAt).toLocaleString("fa-IR")
                  : "هنوز همگام نشده"}
              </span>
            </p>
            <p>
              دریافت اولیه:{" "}
              <span className="font-medium text-stone-800">
                {status.snapshotDone ? "انجام شده" : "در انتظار"}
              </span>
            </p>
            <p>
              در صف ارسال:{" "}
              <span className={`font-medium ${pending > 0 ? "text-amber-600" : "text-stone-800"}`}>
                {pending.toLocaleString("fa-IR")} تغییر
              </span>
            </p>
            {status.lastError && (
              <p className="rounded bg-amber-50 p-2 text-[11px] leading-5 text-amber-800">
                آخرین خطا: {status.lastError}
              </p>
            )}
          </div>

          {conflicts.length > 0 && (
            <div className="mt-2">
              <p className="text-xs font-bold text-stone-700">تعارض‌های اخیر</p>
              <ul className="mt-1 max-h-32 space-y-1 overflow-y-auto">
                {conflicts.map((c, i) => (
                  <li key={i} className="rounded bg-stone-50 p-2 text-[11px] leading-5 text-stone-600">
                    <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] text-stone-700">
                      {FA_DIR[c.dir] ?? c.dir}
                    </span>{" "}
                    <span className="font-medium">{FA_ENTITY[c.entity] ?? c.entity}</span> — {c.note}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            onClick={manualFlush}
            disabled={manualBusy}
            className="mt-3 w-full rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {manualBusy ? "در حال همگام‌سازی…" : "همگام‌سازی الان"}
          </button>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        title={ok ? "همگام‌سازی فعال" : "همگام‌سازی: خطا — کلیک برای جزئیات"}
        className="flex items-center gap-1.5 rounded-full border bg-white/90 px-2.5 py-1 text-[11px] text-stone-600 shadow-sm"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            ok ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
          }`}
        />
        <span>{ok ? "همگام" : "خطای همگام‌سازی"}</span>
        {pending > 0 && <span className="text-stone-400">({pending.toLocaleString("fa-IR")})</span>}
      </button>
    </div>
  );
}
