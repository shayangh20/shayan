/**
 * ابزارهای تاریخ شمسی — بدون وابستگی به کتابخانه خارجی
 * هم در سرور و هم در کلاینت قابل استفاده است.
 */

/** تبدیل تاریخ میلادی به شمسی */
export function gregorianToJalali(
  gy: number,
  gm: number,
  gd: number
): [number, number, number] {
  const gDaysAcc = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    gDaysAcc[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

/** تبدیل تاریخ شمسی به میلادی */
export function jalaliToGregorian(
  jy: number,
  jm: number,
  jd: number
): [number, number, number] {
  jy += 1595;
  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const isLeap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const gDaysInMonth = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 1;
  for (; gm <= 12; gm++) {
    if (gd <= gDaysInMonth[gm]) break;
    gd -= gDaysInMonth[gm];
  }
  return [gy, Math.min(gm, 12), gd];
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** تبدیل ارقام فارسی و عربی به لاتین */
export function toLatinDigits(value: string): string {
  return (value || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** بررسی معتبر بودن تاریخ شمسی (روش رفت‌وبرگشت — بدون نیاز به جدول کبیسه) */
export function isValidJalali(jy: number, jm: number, jd: number): boolean {
  if (!Number.isInteger(jy) || !Number.isInteger(jm) || !Number.isInteger(jd)) return false;
  if (jy < 1 || jm < 1 || jm > 12 || jd < 1 || jd > 31) return false;
  if (jm >= 7 && jm <= 11 && jd > 30) return false;
  if (jm === 12 && jd > 30) return false;
  const g = jalaliToGregorian(jy, jm, jd);
  const back = gregorianToJalali(g[0], g[1], g[2]);
  return back[0] === jy && back[1] === jm && back[2] === jd;
}

/** بررسی معتبر بودن تاریخ ISO میلادی (2025-08-22) */
export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return false;
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return false;
  return d.toISOString().slice(0, 10) === iso;
}

/** پارس رشته تاریخ شمسی (۱۴۰۴/۰۸/۰۱ یا 1404-8-1) */
export function parseJalaliString(
  value: string
): { jy: number; jm: number; jd: number } | null {
  if (!value) return null;
  const normalized = toLatinDigits(value)
    .trim()
    .replace(/[.\-_,،٬\s]/g, "/");
  const m = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (!isValidJalali(jy, jm, jd)) return null;
  return { jy, jm, jd };
}

/** رشته شمسی → ISO میلادی */
export function jalaliToIso(value: string): string | null {
  const p = parseJalaliString(value);
  if (!p) return null;
  const g = jalaliToGregorian(p.jy, p.jm, p.jd);
  return `${g[0]}-${pad2(g[1])}-${pad2(g[2])}`;
}

/** تاریخ (ISO یا Date) → رشته نمایشی شمسی */
export function toJalaliDisplay(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const iso = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  const m = iso.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return "—";
  const j = gregorianToJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  return `${j[0]}/${pad2(j[1])}/${pad2(j[2])}`;
}

/** اجزای شمسی یک تاریخ ISO */
export function isoToJalaliParts(iso: string): [number, number, number] | null {
  const m = (iso || "").slice(0, 10).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  return gregorianToJalali(Number(m[1]), Number(m[2]), Number(m[3]));
}

/** امروز به وقت تهران به‌صورت ISO */
export function todayTehranIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** افزودن n روز به تاریخ ISO */
export function addDaysIso(iso: string, days: number): string {
  const base = (iso || "").slice(0, 10);
  const d = new Date(base + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** طول ماه شمسی */
export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm >= 1 && jm <= 6) return 31;
  if (jm >= 7 && jm <= 11) return 30;
  return isValidJalali(jy, 12, 30) ? 30 : 29;
}

/** افزودن n ماه شمسی به تاریخ ISO (با اصلاح روز اضافه) */
export function addJalaliMonthsIso(iso: string, months: number): string {
  const parts = isoToJalaliParts(iso);
  if (!parts) return iso;
  const [jy, jm, jd] = parts;
  const total = jy * 12 + (jm - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const maxDay = jalaliMonthLength(ny, nm);
  const nd = Math.min(jd, maxDay);
  const g = jalaliToGregorian(ny, nm, nd);
  return `${g[0]}-${pad2(g[1])}-${pad2(g[2])}`;
}

/** تاریخ پایان پیشنهادی دوره: شروع + مدت − ۱ روز */
export function suggestedEndIso(startIso: string, durationMonths: number): string {
  return addDaysIso(addJalaliMonthsIso(startIso, durationMonths), -1);
}

/** تبدیل ISO به Date برای ذخیره در Prisma */
export function isoToDate(iso: string): Date {
  return new Date(iso + "T00:00:00.000Z");
}

/** Date → ISO (بخش تاریخ) */
export function dateToIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** مبلغ: ورودی آزاد → عدد صحیح نامنفی (پشتیبانی ارقام فارسی و جداکننده) */
export function parseAmount(value: string): number | null {
  const normalized = toLatinDigits(value).replace(/[,\s٬]/g, "");
  if (!/^\d+$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isSafeInteger(n) ? n : null;
}

/** نمایش مبلغ با جداکننده هزارگان */
export function formatAmount(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("fa-IR");
}

/** نمایش مبلغ با واحد تومان */
export function formatToman(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${n.toLocaleString("fa-IR")} تومان`;
}
