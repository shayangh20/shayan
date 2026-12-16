// ابزارهای پلاک خودرو ایران — تبدیل، اعتبارسنجی و قالب استاندارد
// قالب استاندارد پلاک ملی: دو رقم سریال + حرف + سه رقم سریال + کد استان دو رقمی
// نمایش فیزیکی (چپ به راست): [نوار آبی] [۲رقم] [حرف] [۳رقم] | [ایران / کد استان]

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** تبدیل ارقام فارسی/عربی به لاتین */
export function faToEnDigits(value: string): string {
  return (value || "")
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** تبدیل ارقام لاتین به فارسی (فقط برای نمایش) */
export function enToFaDigits(value: string): string {
  return (value || "").replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

/** حروف رایج پلاک خودرو در ایران */
export const PLATE_LETTERS = [
  "ب", "ج", "د", "س", "ص", "ط", "ع", "ق", "ل", "م", "ن", "و", "ه", "ی",
  "ت", "پ", "ث", "ش", "ژ", "ک", "گ", "الف",
];

export type PlateParts = {
  two: string; // دو رقم سریال
  letter: string; // حرف
  three: string; // سه رقم سریال
  province: string; // کد استان دو رقمی
};

const LETTER_CLASS = "[\\u0621-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC]";

/**
 * پارس پلاک از رشته‌های مختلف:
 * «12 ب 345 ایران 22» / «12ب345ایران22» / «۱۲ ب ۳۴۵ ایران ۲۲» / «12 ب 345 22»
 * خروجی: بخش‌های پلاک یا null اگر قابل پارس نباشد
 */
export function parsePlateParts(raw: string | null | undefined): PlateParts | null {
  const s = faToEnDigits((raw ?? "").trim());
  if (!s) return null;
  const re = new RegExp(
    `^(\\d{1,2})[^\\d]*(${LETTER_CLASS}{1,4})[^\\d]*(\\d{3})(?:[^\\d]*ایران)?[^\\d]*(\\d{2})\\s*$`
  );
  const m = s.match(re);
  if (!m) return null;
  const [, two, letter, three, province] = m;
  return {
    two: two.padStart(2, "0"),
    letter,
    three,
    province: province.padStart(2, "0"),
  };
}

/** ساخت رشته متعارف از بخش‌های پلاک (ارقام لاتین برای ذخیره‌سازی و جست‌وجو) */
export function formatPlate(p: PlateParts): string {
  return `${p.two} ${p.letter} ${p.three} ایران ${p.province}`;
}

/** آیا پلاک کامل و معتبر است؟ */
export function isPlateComplete(p: PlateParts | null): boolean {
  return !!p && p.two.length === 2 && !!p.letter && p.three.length === 3 && p.province.length === 2;
}

/**
 * نرمال‌سازی ورودی پلاک برای ذخیره‌سازی:
 * اگر قابل پارس باشد قالب متعارف برمی‌گردد، وگرنه متن خام تمیزشده (پلاک قدیمی/موتور و...)
 */
export function normalizePlate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = faToEnDigits(raw.trim()).replace(/\s+/g, " ");
  if (!trimmed) return null;
  const parts = parsePlateParts(trimmed);
  return parts ? formatPlate(parts) : trimmed.slice(0, 40);
}

/** پلاک برای جست‌وجو: هر دو طرف نرمال شود */
export function plateSearchKey(raw: string | null | undefined): string {
  return normalizePlate(raw)?.replace(/\s+/g, "") ?? "";
}
