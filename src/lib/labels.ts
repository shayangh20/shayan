// برچسب‌ها و رنگ‌های وضعیت‌ها — مشترک بین سرور و کلاینت

export const SUB_STATUS_LABELS: Record<string, string> = {
  active: "فعال",
  pending: "در انتظار تأیید مدیر",
  expired: "منقضی‌شده",
  cancelled: "لغوشده",
  rejected: "ردشده",
};

export const SUB_STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  expired: "bg-stone-200 text-stone-600 border-stone-300",
  cancelled: "bg-red-100 text-red-700 border-red-200",
  rejected: "bg-red-100 text-red-700 border-red-200",
};

export const INTAKE_STATUS_LABELS: Record<string, string> = {
  PENDING_REVIEW: "در انتظار بررسی",
  REPAIRING: "در حال تعمیر",
  WAITING_PARTS: "در انتظار قطعه",
  READY: "آماده تحویل",
  DELIVERED: "تحویل داده شده",
};

export const INTAKE_STATUS_COLORS: Record<string, string> = {
  PENDING_REVIEW: "bg-amber-100 text-amber-800 border-amber-200",
  REPAIRING: "bg-sky-100 text-sky-800 border-sky-200",
  WAITING_PARTS: "bg-orange-100 text-orange-800 border-orange-200",
  READY: "bg-emerald-100 text-emerald-800 border-emerald-200",
  DELIVERED: "bg-stone-200 text-stone-600 border-stone-300",
};

export const INTAKE_STATUS_ORDER = [
  "PENDING_REVIEW",
  "REPAIRING",
  "WAITING_PARTS",
  "READY",
  "DELIVERED",
] as const;

export const ITEM_TYPE_LABELS: Record<string, string> = {
  PART: "قطعه",
  SERVICE: "خدمت / اجرت",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  manual: "ثبت دستی",
  cash: "نقدی",
  online: "درگاه آنلاین",
  card: "کارت به کارت",
  deposit: "واریزی تعمیرگاه",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: "پرداخت‌شده",
  pending: "در انتظار پرداخت",
};

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  UNPAID: "پرداخت‌نشده",
  PARTIAL: "پرداخت جزئی",
  PAID: "تسویه‌شده",
};

export const INVOICE_STATUS_COLORS: Record<string, string> = {
  UNPAID: "bg-red-100 text-red-700 border-red-200",
  PARTIAL: "bg-amber-100 text-amber-800 border-amber-200",
  PAID: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export const FUEL_TYPES = ["بنزینی", "دیزل", "دوگانه‌سوز", "هیبریدی", "برقی", "CNG"];
export const GEARBOX_TYPES = ["دستی", "اتوماتیک", "CVT", "دوگانه (DSG)"];

/** وضعیت فاکتور بر اساس مبالغ */
export function invoiceStatus(total: number, paid: number): "UNPAID" | "PARTIAL" | "PAID" {
  const payable = Math.max(total, 0);
  if (payable <= 0) return paid > 0 ? "PAID" : "UNPAID";
  if (paid <= 0) return "UNPAID";
  if (paid >= payable) return "PAID";
  return "PARTIAL";
}

export function vehicleLabel(v: {
  make: string;
  model: string;
  trim?: string | null;
  year?: number | null;
}): string {
  const parts = [v.make, v.model];
  if (v.trim) parts.push(v.trim);
  if (v.year) parts.push(`(${v.year})`);
  return parts.join(" ");
}
