// منطق زمان‌بندی نوبت‌ها — مشترک بین نمایش پورتال و اعتبارسنجی سرور

import { todayTehranIso, addDaysIso, toJalaliDisplay, isoToJalaliParts } from "@/lib/jalali";

export type GarageScheduleConfig = {
  workStart: string;
  workEnd: string;
  slotMinutes: number;
  slotCapacity: number;
  closedDays: string;
};

export type SlotInfo = { time: string; free: number };
export type DaySchedule = { iso: string; jalali: string; weekday: string; slots: SlotInfo[] };

/** شماره روز هفته (0=یکشنبه ... 5=جمعه 6=شنبه) از تاریخ ISO */
function weekdayOfIso(iso: string): number {
  return new Date(iso + "T00:00:00Z").getUTCDay();
}

export const WEEKDAY_LABELS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

/** فهرست روزهای تعطیل تعمیرگاه به صورت مجموعه اعداد */
export function parseClosedDays(closedDays: string): Set<number> {
  return new Set(
    (closedDays || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
  );
}

/** تولید شبکه نوبت‌های یک روز بر اساس ساعات کاری */
function slotsOfDay(config: GarageScheduleConfig): string[] {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const toTime = (min: number) =>
    `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const start = toMin(config.workStart);
  const end = toMin(config.workEnd);
  const step = Math.max(config.slotMinutes || 60, 15);
  const out: string[] = [];
  for (let t = start; t + step <= end; t += step) {
    out.push(toTime(t));
  }
  return out;
}

/** ساعت فعلی تهران به دقیقه از نیمه‌شب */
export function nowTehranMinutes(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  const [h, m] = parts.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * برنامه ۱۴ روز آینده تعمیرگاه با ظرفیت آزاد هر نوبت.
 * bookedCounts: شمارش رزروهای فعال به صورت کلید "date|slot"
 */
export function buildSchedule(
  config: GarageScheduleConfig,
  bookedCounts: Map<string, number>,
  daysCount = 14
): DaySchedule[] {
  const today = todayTehranIso();
  const closed = parseClosedDays(config.closedDays);
  const days: DaySchedule[] = [];
  const nowMin = nowTehranMinutes();

  for (let i = 0; i < daysCount; i++) {
    const iso = addDaysIso(today, i);
    if (closed.has(weekdayOfIso(iso))) continue;
    const allSlots = slotsOfDay(config);
    const slots: SlotInfo[] = allSlots
      .map((time) => {
        const booked = bookedCounts.get(`${iso}|${time}`) ?? 0;
        // امروز: نوبت‌های گذشته در دسترس نیستند (حداقل ۳۰ دقیقه فاصله)
        const isPastToday = i === 0 && (() => {
          const [h, m] = time.split(":").map(Number);
          return (h || 0) * 60 + (m || 0) < nowMin + 30;
        })();
        return { time, free: isPastToday ? 0 : Math.max(config.slotCapacity - booked, 0) };
      })
      .filter((s) => s.free > 0);
    days.push({
      iso,
      jalali: toJalaliDisplay(iso),
      weekday: WEEKDAY_LABELS[weekdayOfIso(iso)],
      slots,
    });
  }
  return days.filter((d) => d.slots.length > 0);
}

/** اعتبارسنجی انتخاب نوبت در سمت سرور — پیام خطا برمی‌گرداند یا null */
export function validateSlotPick(
  config: GarageScheduleConfig,
  bookedCounts: Map<string, number>,
  date: string,
  slot: string
): string | null {
  const today = todayTehranIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "تاریخ نوبت معتبر نیست.";
  if (!/^\d{2}:\d{2}$/.test(slot)) return "ساعت نوبت معتبر نیست.";
  const dayNum = (date.slice(0, 10) as string);
  const diff = (new Date(dayNum + "T00:00:00Z").getTime() - new Date(today + "T00:00:00Z").getTime()) / 86400000;
  if (diff < 0 || diff > 13) return "نوبت فقط تا ۱۴ روز آینده قابل رزرو است.";
  if (parseClosedDays(config.closedDays).has(weekdayOfIso(date))) {
    return "این روز تعمیرگاه تعطیل است.";
  }
  const allSlots = slotsOfDay(config);
  if (!allSlots.includes(slot)) return "ساعت انتخابی خارج از ساعات کاری تعمیرگاه است.";
  if (diff === 0) {
    const [h, m] = slot.split(":").map(Number);
    if ((h || 0) * 60 + (m || 0) < nowTehranMinutes() + 30) {
      return "این ساعت گذشته است؛ ساعت دیگری انتخاب کنید.";
    }
  }
  const booked = bookedCounts.get(`${date}|${slot}`) ?? 0;
  if (booked >= config.slotCapacity) return "ظرفیت این نوبت پر شده است؛ نوبت دیگری انتخاب کنید.";
  return null;
}

/** برچسب فارسی تاریخ نوبت */
export function bookingDateLabel(iso: string): string {
  const parts = isoToJalaliParts(iso);
  if (!parts) return iso;
  return `${toJalaliDisplay(iso)} (${WEEKDAY_LABELS[weekdayOfIso(iso)]})`;
}
