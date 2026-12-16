"use client";

// کارت فلیپ شیشه‌ای ۳بعدی + نوار قدرت رمز — مشترک بین ورود مشتریان و پرسنل
// هر وجه، پوشش perspective خودش را دارد؛ ارتفاع ظرف = ارتفاع وجه فعال
// (اندازه‌گیری با ResizeObserver) تا دو فرم با ارتفاع متفاوت درست کار کنند.

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** ظاهر استاندارد کارت شیشه‌ای صفحات ورود */
export const GLASS_CARD =
  "rounded-2xl border border-white/50 bg-white/85 p-6 shadow-xl backdrop-blur-xl";

const FLIP = { transition: "transform 600ms", transformStyle: "preserve-3d" as const, backfaceVisibility: "hidden" as const };

export function FlipCard({
  flipped,
  front,
  back,
}: {
  flipped: boolean;
  front: ReactNode;
  back: ReactNode;
}) {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const el = flipped ? backRef.current : frontRef.current;
      if (el) setHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (frontRef.current) ro.observe(frontRef.current);
    if (backRef.current) ro.observe(backRef.current);
    return () => ro.disconnect();
  }, [flipped]);

  return (
    <div className="relative transition-[height] duration-500" style={{ height: height || undefined }}>
      {/* روی کارت — ورود */}
      <div
        className="absolute inset-0"
        style={{
          perspective: 1200,
          pointerEvents: flipped ? "none" : "auto",
          opacity: flipped ? 0 : 1,
          transition: "opacity 300ms 200ms",
        }}
      >
        <div className="h-full w-full" style={{ ...FLIP, transform: flipped ? "rotateY(-180deg)" : "rotateY(0deg)" }}>
          <div ref={frontRef}>{front}</div>
        </div>
      </div>
      {/* پشت کارت — ثبت‌نام */}
      <div
        className="absolute inset-0"
        style={{
          perspective: 1200,
          pointerEvents: flipped ? "auto" : "none",
          opacity: flipped ? 1 : 0,
          transition: "opacity 300ms 200ms",
        }}
      >
        <div className="h-full w-full" style={{ ...FLIP, transform: flipped ? "rotateY(0deg)" : "rotateY(180deg)" }}>
          <div ref={backRef}>{back}</div>
        </div>
      </div>
    </div>
  );
}

function scorePassword(v: string): number {
  if (!v) return 0;
  let s = 0;
  if (v.length >= 6) s++;
  if (v.length >= 10) s++;
  if (/[A-Za-z]/.test(v) && /\d/.test(v)) s++;
  if (/[^A-Za-z0-9]/.test(v) || (/[A-Z]/.test(v) && /[a-z]/.test(v))) s++;
  return s;
}

/** نوار قدرت رمز ۴قطعه‌ای — هم‌زمان با تایپ به‌روز می‌شود */
export function PasswordMeter({ value }: { value: string }) {
  const score = scorePassword(value);
  const labels = ["خیلی ضعیف", "ضعیف", "متوسط", "قوی", "بسیار قوی"];
  const colors = ["bg-red-500", "bg-orange-500", "bg-yellow-500", "bg-emerald-500", "bg-emerald-600"];
  return (
    <div className="pt-1">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${i < score ? colors[score] : "bg-stone-200"}`}
          />
        ))}
      </div>
      <p className="mt-1 text-[11px] text-stone-500">
        قدرت رمز: {value ? labels[score] : "—"}
      </p>
    </div>
  );
}
