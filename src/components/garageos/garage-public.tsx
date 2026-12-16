// صفحه عمومی اختصاصی هر تعمیرگاه — فقط اطلاعات همان تعمیرگاه + رزرو مستقیم بدون ورود
// بازدیدکننده (بدون نشست): انتخاب روز/ساعت + فرم کوتاه → نوبت ثبت می‌شود (PublicBooking)
// پرسنل/مدیر واردشده: پیش‌نمایش فقط‌خواندنی صفحه عمومی

import { MapPin, Phone, Clock, CalendarCheck, Wrench, Info } from "lucide-react";
import {
  parseClosedDays,
  WEEKDAY_LABELS,
  type DaySchedule,
} from "@/lib/schedule";
import PublicBooking from "@/components/garageos/public-booking";
import GarageStaffLogin from "@/components/garageos/garage-staff-login";

export default function GaragePublicPage({
  slug,
  garage,
  days,
  showCta,
}: {
  slug: string;
  garage: {
    name: string;
    address: string | null;
    phone: string | null;
    workStart: string;
    workEnd: string;
    closedDays: string;
  };
  days: DaySchedule[];
  showCta: boolean; // بازدیدکننده بدون نشست → فرم رزرو مستقیم نمایش داده شود
}) {
  const closed = parseClosedDays(garage.closedDays);
  const closedLabels = WEEKDAY_LABELS.filter((_, i) => closed.has(i));

  return (
    <div dir="rtl" className="flex min-h-screen flex-col bg-stone-100">
      {/* سربرگ تعمیرگاه — تم کهربایی هماهنگ با صفحه ورود */}
      <div className="bg-gradient-to-br from-stone-900 via-stone-800 to-red-950 px-4 pb-10 pt-12 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-600 shadow-lg shadow-red-900/40">
          <Wrench className="h-8 w-8 text-white" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-white sm:text-3xl">{garage.name}</h1>

        <div className="mx-auto mt-4 flex max-w-md flex-col items-center gap-1.5 text-sm text-stone-300">
          {garage.address && (
            <p className="flex items-start justify-center gap-1.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              {garage.address}
            </p>
          )}
          {garage.phone && (
            <a
              href={`tel:${garage.phone}`}
              dir="ltr"
              className="flex items-center gap-1.5 tabular-nums transition hover:text-red-300"
            >
              <Phone className="h-4 w-4 shrink-0 text-red-400" />
              {garage.phone}
            </a>
          )}
          <p className="flex items-center gap-1.5">
            <Clock className="h-4 w-4 shrink-0 text-red-400" />
            ساعت کاری: {garage.workStart} تا {garage.workEnd}
            {closedLabels.length > 0 && (
              <span className="text-stone-400">— تعطیل: {closedLabels.join(" و ")}</span>
            )}
          </p>
        </div>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {showCta && days.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-dashed bg-white p-8 text-center shadow-sm">
            <CalendarCheck className="mx-auto h-8 w-8 text-stone-300" />
            <p className="mt-3 text-sm font-bold text-stone-700">
              در روزهای آینده نوبت آزادی ثبت نشده است
            </p>
            <p className="mt-2 text-xs text-stone-500">
              برای هماهنگی نوبت با تعمیرگاه تماس بگیرید
              {garage.phone ? `: ${garage.phone}` : "."}
            </p>
          </div>
        ) : showCta ? (
          <div>
            {/* مسیر اصلی: ورود با شماره موبایل → پورتال قفل روی همین تعمیرگاه */}
            <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
              <p className="text-sm font-bold text-stone-700">رزرو آنلاین با حساب کاربری</p>
              <p className="mt-1 text-xs leading-5 text-stone-500">
                با شماره موبایل خود وارد شوید؛ پورتال فقط همین تعمیرگاه را نشان می‌دهد و
                نوبت‌های قبلی و خودروهای شما هم آنجاست.
              </p>
              <a
                href={`/login?next=/g/${encodeURIComponent(slug)}`}
                className="mx-auto mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-base font-bold text-white shadow-md shadow-red-900/20 transition hover:bg-red-700 sm:w-auto sm:px-10"
              >
                <CalendarCheck className="h-5 w-5" />
                ورود و رزرو نوبت
              </a>
            </div>

            <div className="my-6 flex items-center gap-3 text-xs text-stone-400">
              <span className="h-px flex-1 bg-stone-200" />
              یا بدون ثبت‌نام، همین‌جا سریع رزرو کنید
              <span className="h-px flex-1 bg-stone-200" />
            </div>

            <PublicBooking
              slug={slug}
              garageName={garage.name}
              garagePhone={garage.phone}
              days={days}
            />
          </div>
        ) : (
          <>
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-stone-800">
              <CalendarCheck className="h-5 w-5 text-red-600" />
              نوبت‌های آزاد ۱۴ روز آینده
            </h2>
            {days.length === 0 ? (
              <p className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-stone-400">
                در روزهای آینده نوبت آزادی ثبت نشده است؛ با تعمیرگاه تماس بگیرید.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {days.map((d) => (
                  <div key={d.iso} className="rounded-xl border bg-card p-4 shadow-sm">
                    <p className="text-sm font-bold text-stone-800">{d.jalali}</p>
                    <p className="mt-0.5 text-xs text-stone-500">{d.weekday}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {d.slots.map((s) => (
                        <span
                          key={s.time}
                          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs tabular-nums text-red-800"
                        >
                          {s.time}
                          <span className="ms-1 text-[10px] text-red-600">
                            ({s.free.toLocaleString("fa-IR")} ظرفیت)
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-stone-400">
              <Info className="h-3.5 w-3.5 shrink-0" />
              شما با حساب کاربری وارد شده‌اید؛ این پیش‌نمایش صفحه عمومی تعمیرگاه است.
              برای دیدن حالت بازدیدکننده، لینک را در پنجره ناشناس (Incognito) باز کنید.
            </p>
          </>
        )}
      </main>

      {/* ورود پرسنل همین تعمیرگاه — فقط برای بازدیدکننده بدون نشست */}
      {showCta && <GarageStaffLogin />}

      <footer className="border-t bg-white py-3 text-center text-xs text-stone-400">
        قدرت‌گرفته از{" "}
        <a href="/" className="font-bold text-red-700 hover:underline">
          MyGarage
        </a>{" "}
        — سامانه مدیریت تعمیرگاه خودرو
      </footer>
    </div>
  );
}
