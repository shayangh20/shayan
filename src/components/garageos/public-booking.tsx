"use client";

// رزرو مستقیم برای بازدیدکننده صفحه اختصاصی تعمیرگاه — بدون ثبت‌نام و بدون ورود.
// بازدیدکننده روز و ساعت را انتخاب می‌کند، فرم کوتاه را پر می‌کند و نوبت ثبت می‌شود.

import { useMemo, useRef, useState } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Car,
  Loader2,
  MessageSquareText,
  Phone,
  User,
} from "lucide-react";
import { createPublicBooking } from "@/app/g/[slug]/public-actions";
import { PlateInput } from "@/components/garageos/plate";
import type { DaySchedule } from "@/lib/schedule";

export default function PublicBooking({
  slug,
  garageName,
  garagePhone,
  days,
}: {
  slug: string;
  garageName: string;
  garagePhone: string | null;
  days: DaySchedule[];
}) {
  const [selDate, setSelDate] = useState<string>(days[0]?.iso ?? "");
  const [selSlot, setSelSlot] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [plate, setPlate] = useState("");
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const day = useMemo(() => days.find((d) => d.iso === selDate), [days, selDate]);

  function pickSlot(time: string) {
    setSelSlot(time);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!day || !selSlot || pending) return;
    setPending(true);
    setError(null);
    const res = await createPublicBooking({
      slug,
      name,
      phone,
      date: day.iso,
      slot: selSlot,
      problem,
      vehicleMake: make,
      vehicleModel: model,
      vehiclePlate: plate,
    });
    setPending(false);
    if (res.ok) {
      setDone(true);
    } else {
      setError(res.message || "خطا در ثبت نوبت؛ دوباره تلاش کنید.");
    }
  }

  function reset() {
    setDone(false);
    setSelSlot(null);
    setName("");
    setPhone("");
    setMake("");
    setModel("");
    setPlate("");
    setProblem("");
    setError(null);
  }

  if (done && day && selSlot) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-red-600" />
        <h3 className="mt-3 text-lg font-extrabold text-red-800">نوبت شما ثبت شد</h3>
        <p className="mt-1 text-sm text-stone-600">
          تعمیرگاه نوبت شما را بررسی و تأیید می‌کند؛ در صورت نیاز با شما تماس می‌گیرد.
        </p>
        <div className="mx-auto mt-4 max-w-sm space-y-1.5 rounded-xl bg-stone-50 p-4 text-sm text-stone-700">
          <p>
            تعمیرگاه: <span className="font-bold">{garageName}</span>
          </p>
          <p>
            روز: <span className="font-bold">{day.jalali}</span> ({day.weekday})
          </p>
          <p dir="ltr" className="tabular-nums">
            ساعت: <span className="font-bold">{selSlot}</span>
          </p>
          <p>
            به نام: <span className="font-bold">{name}</span>
          </p>
        </div>
        {garagePhone && (
          <a
            href={`tel:${garagePhone}`}
            dir="ltr"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-red-700 hover:underline"
          >
            <Phone className="h-4 w-4" />
            {garagePhone}
          </a>
        )}
        <button
          onClick={reset}
          className="mt-4 block w-full rounded-xl border border-stone-300 bg-white px-6 py-3 text-sm font-bold text-stone-700 transition hover:bg-stone-50 sm:mx-auto sm:w-auto"
        >
          ثبت نوبت دیگر
        </button>
      </div>
    );
  }

  return (
    <div>
      {/* انتخاب روز */}
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-stone-800">
        <CalendarCheck className="h-5 w-5 text-red-600" />
        ۱. روز و ساعت را انتخاب کنید
      </h2>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
        {days.map((d) => {
          const active = d.iso === selDate;
          return (
            <button
              key={d.iso}
              onClick={() => {
                setSelDate(d.iso);
                setSelSlot(null);
              }}
              className={`shrink-0 rounded-xl border px-4 py-2.5 text-center transition ${
                active
                  ? "border-red-600 bg-red-600 text-white shadow-md shadow-red-900/20"
                  : "border-stone-200 bg-white text-stone-700 hover:border-red-300"
              }`}
            >
              <span className="block text-sm font-bold">{d.weekday}</span>
              <span
                className={`mt-0.5 block text-xs tabular-nums ${active ? "text-red-50" : "text-stone-500"}`}
              >
                {d.jalali}
              </span>
            </button>
          );
        })}
      </div>

      {/* انتخاب ساعت */}
      {day && (
        <div className="mt-3 flex flex-wrap gap-2">
          {day.slots.map((s) => {
            const active = s.time === selSlot;
            return (
              <button
                key={s.time}
                onClick={() => pickSlot(s.time)}
                className={`rounded-lg border px-3 py-2 text-sm tabular-nums transition ${
                  active
                    ? "border-red-600 bg-red-50 font-bold text-red-800"
                    : "border-red-200 bg-red-50/60 text-red-800 hover:border-red-400"
                }`}
              >
                {s.time}
                <span className="ms-1 text-[10px] text-red-600">
                  ({s.free.toLocaleString("fa-IR")} ظرفیت)
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* فرم مشخصات */}
      <div ref={formRef} className="mt-6 scroll-mt-4">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-stone-800">
          <User className="h-5 w-5 text-red-600" />
          ۲. مشخصات خود را بنویسید
          {day && selSlot && (
            <span className="rounded-lg bg-red-100 px-2.5 py-1 text-xs font-bold tabular-nums text-red-800">
              {day.weekday} {day.jalali} — ساعت {selSlot}
            </span>
          )}
        </h2>

        <form onSubmit={submit} className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-stone-600">نام و نام خانوادگی *</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500"
                placeholder="مثلاً علی محمدی"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-stone-600">شماره موبایل *</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                inputMode="numeric"
                dir="ltr"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm tabular-nums outline-none focus:border-red-500"
                placeholder="09123456789"
              />
            </label>
          </div>

          <fieldset className="rounded-xl border border-stone-200 p-3">
            <legend className="flex items-center gap-1 px-1 text-xs font-bold text-stone-600">
              <Car className="h-3.5 w-3.5" />
              خودروی شما *
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={make}
                onChange={(e) => setMake(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500"
                placeholder="سازنده (ایران‌خودرو)"
              />
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500"
                placeholder="مدل (پژو ۲۰۶)"
              />
            </div>
            <div className="mt-3">
              <span className="mb-1 block text-xs font-bold text-stone-600">پلاک (اختیاری)</span>
              <PlateInput value={plate} onChange={setPlate} optional />
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-xs font-bold text-stone-600">
              <MessageSquareText className="h-3.5 w-3.5" />
              شرح مشکل خودرو *
            </span>
            <textarea
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              required
              rows={3}
              className="w-full resize-none rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500"
              placeholder="مثلاً صبح‌ها استارت نمی‌خورد و باتری ضعیف شده است."
            />
          </label>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-bold text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || !selSlot}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-base font-bold text-white shadow-md shadow-red-900/20 transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <CalendarCheck className="h-5 w-5" />
            )}
            {pending ? "در حال ثبت..." : selSlot ? "ثبت نوبت" : "اول روز و ساعت را انتخاب کنید"}
          </button>
          <p className="text-center text-xs text-stone-400">
            ثبت‌نام لازم نیست؛ نوبت با همین شماره موبایل ثبت می‌شود و تعمیرگاه آن را می‌بیند.
          </p>
        </form>
      </div>
    </div>
  );
}
