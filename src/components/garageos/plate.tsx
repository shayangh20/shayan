"use client";

// پلاک ایرانی — ورودی زیبا و نمایش‌دهنده شبیه پلاک واقعی
// چیدمان فیزیکی پلاک (چپ به راست): نوار آبی | دو رقم | حرف | سه رقم | ایران + کد استان

import { forwardRef, useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  faToEnDigits,
  enToFaDigits,
  PLATE_LETTERS,
  parsePlateParts,
  formatPlate,
  isPlateComplete,
} from "@/lib/plate";

// ---------- نمایش پلاک (فقط‌خواندنی) ----------

export function IranPlate({
  value,
  size = "md",
  className = "",
}: {
  value: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}) {
  const parts = parsePlateParts(value);
  if (!parts) {
    return (
      <span
        dir="ltr"
        className={`inline-block whitespace-nowrap rounded border bg-stone-50 px-1.5 tabular-nums text-stone-600 ${className} ${
          size === "sm" ? "text-[11px] py-0.5" : "py-1 text-sm"
        }`}
      >
        {(value ?? "").trim() || "—"}
      </span>
    );
  }
  const band = size === "sm" ? "w-5" : "w-7";
  const text = size === "sm" ? "text-[13px]" : "text-xl";
  const flag = size === "sm" ? "h-[5px] w-3" : "h-2 w-4";
  const gap = size === "sm" ? "gap-1 px-1.5" : "gap-1.5 px-2.5";
  return (
    <span
      dir="ltr"
      className={`inline-flex items-stretch overflow-hidden rounded-md border-2 border-stone-800 bg-white shadow-sm ${className}`}
    >
      {/* نوار آبی اروپایی با پرچم */}
      <span className={`flex ${band} shrink-0 flex-col items-center justify-between bg-blue-800 py-0.5`}>
        <span className={`overflow-hidden rounded-[1px] ${flag} flex flex-col`}>
          <span className="h-1/3 bg-green-600" />
          <span className="h-1/3 bg-white" />
          <span className="h-1/3 bg-red-600" />
        </span>
        {size === "md" && (
          <span className="text-[5px] font-bold leading-[1.15] text-white">
            I.R.I
            <br />
            RAN
          </span>
        )}
      </span>
      {/* دو رقم + حرف + سه رقم */}
      <span className={`flex items-center ${gap} font-black tabular-nums text-stone-900 ${text}`}>
        <span>{enToFaDigits(parts.two)}</span>
        <span className="w-4 text-center">{parts.letter}</span>
        <span>{enToFaDigits(parts.three)}</span>
      </span>
      {/* کادر ایران + کد استان */}
      <span
        className={`ml-1 flex flex-col items-center justify-center border-l-2 border-stone-800 bg-stone-50 ${
          size === "sm" ? "px-1" : "px-1.5"
        }`}
      >
        <span className={`font-bold text-stone-800 ${size === "sm" ? "text-[7px]" : "text-[9px]"}`}>
          ایران
        </span>
        <span className={`font-black tabular-nums leading-none text-stone-900 ${text}`}>
          {enToFaDigits(parts.province)}
        </span>
      </span>
    </span>
  );
}

// ---------- ورودی پلاک (فرم‌ها) ----------

export function PlateInput({
  value,
  onChange,
  optional = false,
}: {
  value: string;
  onChange: (v: string) => void;
  optional?: boolean;
}) {
  const parsed = parsePlateParts(value);
  const [manual, setManual] = useState(() => !!value.trim() && !parsed);
  const [two, setTwo] = useState(() => parsed?.two ?? "");
  const [letter, setLetter] = useState(() => parsed?.letter ?? "");
  const [three, setThree] = useState(() => parsed?.three ?? "");
  const [province, setProvince] = useState(() => parsed?.province ?? "");

  const threeRef = useRef<HTMLInputElement>(null);
  const provinceRef = useRef<HTMLInputElement>(null);
  const twoRef = useRef<HTMLInputElement>(null);
  const letterRef = useRef<HTMLSelectElement>(null);

  // ارسال مقدار به فرم والد
  useEffect(() => {
    if (manual) return; // در حالت دستی، خود Input onChange دارد
    if (two.length === 2 && letter && three.length === 3 && province.length === 2) {
      onChange(formatPlate({ two, letter, three, province }));
    } else {
      const partial = [two, letter, three, province].filter(Boolean).join(" ");
      onChange(partial);
    }
  }, [two, letter, three, province, manual]);

  function digitInput(raw: string, max: number): string {
    return faToEnDigits(raw).replace(/\D/g, "").slice(0, max);
  }

  const complete = isPlateComplete({ two, letter, three, province });
  const anyInput = two || letter || three || province;

  if (manual) {
    return (
      <div className="space-y-1.5">
        <Input
          dir="ltr"
          className="text-left"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="مثلاً 12 ب 345 ایران 22 یا پلاک قدیمی"
        />
        <button
          type="button"
          className="text-xs font-medium text-red-700 underline-offset-2 hover:underline"
          onClick={() => {
            setManual(false);
            const p = parsePlateParts(value);
            setTwo(p?.two ?? "");
            setLetter(p?.letter ?? "");
            setThree(p?.three ?? "");
            setProvince(p?.province ?? "");
          }}
        >
          بازگشت به ورودی تصویری پلاک
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {/* خود پلاک */}
      <div
        dir="ltr"
        className="inline-flex items-stretch overflow-hidden rounded-lg border-[3px] border-stone-800 bg-white shadow-md"
      >
        {/* نوار آبی */}
        <div className="flex w-8 shrink-0 flex-col items-center justify-between bg-blue-800 py-1">
          <span className="h-2.5 w-4 overflow-hidden rounded-[1px] border border-stone-300">
            <span className="flex h-full flex-col">
              <span className="h-1/3 bg-green-600" />
              <span className="h-1/3 bg-white" />
              <span className="h-1/3 bg-red-600" />
            </span>
          </span>
          <span className="text-[6px] font-bold leading-[1.2] text-white">
            I.R.I
            <br />
            RAN
          </span>
        </div>

        {/* بخش‌های شماره */}
        <div className="flex items-center gap-1.5 px-2 py-2">
          <input
            ref={twoRef}
            inputMode="numeric"
            maxLength={2}
            className="h-10 w-11 rounded border border-stone-200 bg-stone-50 text-center text-xl font-black tabular-nums text-stone-900 outline-none transition focus:border-red-600 focus:bg-white focus:ring-2 focus:ring-red-500/40"
            value={enToFaDigits(two)}
            placeholder="۰۰"
            onChange={(e) => {
              const v = digitInput(e.target.value, 2);
              setTwo(v);
              if (v.length === 2) (letterRef.current as HTMLSelectElement | null)?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !two) setTwo("");
            }}
          />
          <PlateLetterSelect
            ref={letterRef}
            value={letter}
            onChange={(v) => {
              setLetter(v);
              threeRef.current?.focus();
            }}
          />
          <input
            ref={threeRef}
            inputMode="numeric"
            maxLength={3}
            className="h-10 w-14 rounded border border-stone-200 bg-stone-50 text-center text-xl font-black tabular-nums text-stone-900 outline-none transition focus:border-red-600 focus:bg-white focus:ring-2 focus:ring-red-500/40"
            value={enToFaDigits(three)}
            placeholder="۰۰۰"
            onChange={(e) => {
              const v = digitInput(e.target.value, 3);
              setThree(v);
              if (v.length === 3) provinceRef.current?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !three) (letterRef.current as HTMLSelectElement | null)?.focus();
            }}
          />
          {/* کادر ایران + کد استان */}
          <div className="ml-1 flex flex-col items-center justify-center gap-0.5 border-l-[3px] border-stone-800 bg-stone-50 px-1.5 py-1">
            <span className="text-[9px] font-bold text-stone-700">ایران</span>
            <input
              ref={provinceRef}
              inputMode="numeric"
              maxLength={2}
              className="h-8 w-10 rounded border border-stone-200 bg-white text-center text-lg font-black tabular-nums text-stone-900 outline-none transition focus:border-red-600 focus:ring-2 focus:ring-red-500/40"
              value={enToFaDigits(province)}
              placeholder="۰۰"
              onChange={(e) => setProvince(digitInput(e.target.value, 2))}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !province) threeRef.current?.focus();
              }}
            />
          </div>
        </div>
      </div>

      {/* راهنما */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className={complete ? "text-red-700" : anyInput ? "text-red-600" : "text-stone-400"}>
          {complete
            ? "پلاک کامل و معتبر است ✓"
            : optional
              ? "پلاک اختیاری است — دو رقم، حرف، سه رقم و کد استان را وارد کنید"
              : "دو رقم، حرف، سه رقم و کد استان را وارد کنید"}
        </span>
        <button
          type="button"
          className="font-medium text-stone-500 underline-offset-2 hover:text-stone-700 hover:underline"
          onClick={() => {
            onChange(value);
            setManual(true);
          }}
        >
          پلاک قدیمی / متفاوت است؟ ورود دستی
        </button>
      </div>
    </div>
  );
}

// سلکت حرف پلاک — با ref برای فوکوس خودکار

const PlateLetterSelect = forwardRef<HTMLSelectElement, { value: string; onChange: (v: string) => void }>(
  function PlateLetterSelect({ value, onChange }, ref) {
    return (
      <select
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-14 cursor-pointer appearance-none rounded border border-stone-200 bg-stone-50 text-center text-xl font-black text-stone-900 outline-none transition focus:border-red-600 focus:bg-white focus:ring-2 focus:ring-red-500/40 ${
          value ? "" : "text-stone-300"
        }`}
        aria-label="حرف پلاک"
      >
        <option value="">—</option>
        {PLATE_LETTERS.map((l) => (
          <option key={l} value={l}>
            {l}
          </option>
        ))}
      </select>
    );
  }
);
