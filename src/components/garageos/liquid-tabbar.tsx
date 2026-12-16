"use client";

// نوار تب پایین‌صفحه «حباب مایع» — گلس‌مورفیسم با افکت gooey
// دو دایره با سرعت متفاوت + فیلتر SVG = حباب مایعی که بین تب‌ها کش می‌آید و می‌لغزد
// (فقط موبایل — در دسکتاپ تب‌های بالای سربرگ نمایش داده می‌شوند)

import type { LucideIcon } from "lucide-react";

export type LiquidTab = {
  key: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
};

export function LiquidTabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: readonly LiquidTab[];
  active: string;
  onChange: (key: string) => void;
}) {
  const count = Math.max(tabs.length, 1);
  const idx = Math.max(
    tabs.findIndex((t) => t.key === active),
    0
  );
  // مرکز آیتم فعال در چیدمان راست‌به‌چپ (درصد از راست)
  const pct = ((idx + 0.5) / count) * 100;

  return (
    <>
      {/* فیلتر gooey — دو دایره را به یک حباب مایع تبدیل می‌کند */}
      <svg aria-hidden className="absolute h-0 w-0">
        <defs>
          <filter id="liquid-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur" />
            <feColorMatrix
              in="blur"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
            />
          </filter>
        </defs>
      </svg>

      <nav
        dir="rtl"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 md:hidden"
      >
        <div className="relative overflow-hidden rounded-[2rem] border border-white/60 bg-white/70 shadow-lg shadow-stone-900/10 backdrop-blur-xl">
          {/* لایه حباب مایع: فقط روی ردیف آیکون‌ها — دایره سریع + دایره کند که آن را می‌کشد */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[52px]"
            style={{ filter: "url(#liquid-goo)" }}
          >
            <div
              className="absolute h-10 w-10 rounded-full bg-red-600"
              style={{
                top: 26,
                right: `${pct}%`,
                transform: "translate(50%, -50%)",
                transition: "right 0.38s cubic-bezier(0.55, -0.25, 0.3, 1.35)",
              }}
            />
            <div
              className="absolute h-8 w-8 rounded-full bg-red-500/90"
              style={{
                top: 26,
                right: `${pct}%`,
                transform: "translate(50%, -50%)",
                transition: "right 0.62s cubic-bezier(0.45, -0.35, 0.3, 1.2)",
              }}
            />
          </div>

          <div className="relative grid auto-cols-fr grid-flow-col">
            {tabs.map((t) => {
              const isActive = t.key === active;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onChange(t.key)}
                  className="relative flex flex-col items-center gap-0.5 px-1 py-2.5 outline-none"
                >
                  <span className="relative flex h-8 w-8 items-center justify-center">
                    <t.icon
                      className={`h-6 w-6 transition-colors duration-300 ${
                        isActive ? "text-white" : "text-stone-500"
                      }`}
                    />
                    {!!t.badge && t.badge > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                        {t.badge.toLocaleString("fa-IR")}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-bold transition-colors duration-300 ${
                      isActive ? "text-red-700" : "text-stone-500"
                    }`}
                  >
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </>
  );
}
