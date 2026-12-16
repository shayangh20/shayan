"use client";

// کامپوننت‌های مشترک MyGarage

import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toJalaliDisplay, formatToman } from "@/lib/jalali";
import {
  SUB_STATUS_LABELS,
  SUB_STATUS_COLORS,
  INTAKE_STATUS_LABELS,
  INTAKE_STATUS_COLORS,
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_COLORS,
} from "@/lib/labels";

export function SubStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={SUB_STATUS_COLORS[status] ?? "bg-stone-100 text-stone-700"}>
      {SUB_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function IntakeStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={INTAKE_STATUS_COLORS[status] ?? "bg-stone-100 text-stone-700"}>
      {INTAKE_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={INVOICE_STATUS_COLORS[status] ?? "bg-stone-100 text-stone-700"}>
      {INVOICE_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function JalaliText({ value }: { value: string | null | undefined }) {
  return <span className="tabular-nums">{toJalaliDisplay(value)}</span>;
}

export function Money({ value }: { value: number | null | undefined }) {
  return <span className="tabular-nums whitespace-nowrap">{formatToman(value)}</span>;
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-12 text-center">
      <p className="font-medium text-stone-600">{title}</p>
      {description && <p className="mt-1 text-sm text-stone-400">{description}</p>}
    </div>
  );
}

/** فیلد فرم با برچسب */
export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string | null;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium text-stone-700">{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-stone-400">{hint}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** ورودی تاریخ شمسی با اعتبارسنجی زنده */
export function JalaliInput({
  value,
  onChange,
  placeholder = "1404/08/01",
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [touched, setTouched] = useState(false);
  const normalized = value.trim();
  const looksValid = /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(normalized) || normalized === "";
  return (
    <div>
      <Input
        dir="ltr"
        className="text-left tabular-nums"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      {touched && !looksValid && (
        <p className="mt-1 text-xs text-red-600">قالب صحیح: 1404/08/01</p>
      )}
    </div>
  );
}

/** تبدیل ارقام فارسی/عربی به لاتین */
function toLatinDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

/** ورودی مبلغ — ویرگول هزارگان هم‌زمان با تایپ دیده می‌شود (250000 → 250,000) */
export function AmountInput({
  value,
  onChange,
  placeholder = "70000000",
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    // تعداد رقم‌های قبل از نشانگر نگه داشته می‌شود تا بعد از قالب‌بندی سر جایش برگردد
    const caret = el.selectionStart ?? el.value.length;
    const digitsBefore = toLatinDigits(el.value.slice(0, caret)).match(/\d/g)?.length ?? 0;
    const digits = toLatinDigits(el.value)
      .replace(/[^\d]/g, "")
      .replace(/^0+(?=\d)/, "")
      .slice(0, 15);
    onChange(digits);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      let count = 0;
      let pos = 0;
      while (pos < input.value.length && count < digitsBefore) {
        if (/\d/.test(input.value[pos])) count++;
        pos++;
      }
      try {
        input.setSelectionRange(pos, pos);
      } catch {
        /* روی برخی مرورگرها ست‌کردن نشانگر ممکن نیست */
      }
    });
  }

  const latin = toLatinDigits(value).replace(/[^\d]/g, "");
  const display = latin ? Number(latin).toLocaleString("en-US") : "";
  const preview = latin ? Number(latin).toLocaleString("fa-IR") + " تومان" : "";
  return (
    <div>
      <Input
        ref={inputRef}
        dir="ltr"
        inputMode="numeric"
        className="text-left tabular-nums"
        value={display}
        disabled={disabled}
        placeholder={placeholder}
        onChange={handleChange}
      />
      {preview && <p className="mt-1 text-xs text-stone-400">{preview}</p>}
    </div>
  );
}

/** دیالوگ تأیید حذف */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  busy,
  confirmLabel,
  tone = "destructive",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  busy?: boolean;
  confirmLabel?: string; // متن دکمه تأیید (پیش‌فرض: حذف)
  tone?: "destructive" | "primary";
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" dir="rtl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button
            variant={tone === "primary" ? "default" : "destructive"}
            className={tone === "primary" ? "bg-red-600 hover:bg-red-700" : ""}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "..." : confirmLabel ?? "بله، حذف شود"}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** کارت آمار */
export function StatCard({
  title,
  value,
  hint,
  icon,
}: {
  title: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-stone-500">{title}</p>
        {icon && <div className="text-red-700">{icon}</div>}
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-stone-800">{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-400">{hint}</p>}
    </div>
  );
}

// ---------- فایل PDF فاکتور: ابزارهای مشترک ----------

/** نمایش حجم فایل به فارسی */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} مگابایت`;
  }
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("fa-IR")} کیلوبایت`;
}

/** دانلود فایل PDF از داده base64 (در مرورگر) */
export function downloadBase64Pdf(
  data: string,
  fileName: string
): boolean {
  try {
    const byteChars = atob(data);
    const bytes = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName || "فاکتور.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}
