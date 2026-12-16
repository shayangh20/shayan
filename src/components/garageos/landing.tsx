import Link from "next/link";
import {
  Users,
  ClipboardList,
  Globe,
  Star,
  CheckCircle2,
  Wrench,
  Car,
  BellRing,
  CalendarDays,
  MonitorSmartphone,
  Camera,
  LogIn,
  Sparkles,
  BadgeCheck,
  ArrowUp,
} from "lucide-react";

// صفحه اصلی MyGarage — طراحی الهام‌گرفته از لندینگ سرویس‌های خودرویی
// (هیرو تیره با عکس، ردیف ۳ ویژگی، کارت بزرگ هایلایت، ردیف امکانات، مراحل، نظرات، سوالات متداول، نوار CTA ثابت)

const FEATURES = [
  {
    icon: Users,
    title: "مشتری و خودرو",
    desc: "پرونده کامل هر مشتری و خودروی او",
  },
  {
    icon: ClipboardList,
    title: "پذیرش تا فاکتور",
    desc: "ثبت خرابی، قطعات و هزینه‌ها",
  },
  {
    icon: Globe,
    title: "پورتال مشتریان",
    desc: "مشتری وضعیت خودرو را آنلاین می‌بیند",
  },
];

const CAPABILITIES = [
  {
    icon: Car,
    title: "پرونده مشتریان و خودروها",
    desc: "مشخصات کامل خودرو با پلاک، شماره شاسی و کیلومتر؛ تاریخچه تمام پذیرش‌های قبلی در چند ثانیه در دسترس است.",
  },
  {
    icon: ClipboardList,
    title: "پذیرش و تعمیرات",
    desc: "شرح خرابی، تشخیص تعمیرکار، قطعات و مصالح با قیمت — همه‌چیز شفاف و قابل چاپ برای مشتری.",
  },
  {
    icon: Camera,
    title: "عکس و فاکتور",
    desc: "عکس‌های قبل و بعد تعمیر و فایل فاکتور برای هر پذیرش ضمیمه می‌شود؛ هیچ اختلافی پیش نمی‌آید.",
  },
  {
    icon: Globe,
    title: "پورتال مشتریان",
    desc: "مشتری با شماره موبایل و کد یکبار مصرف وارد می‌شود و روند تعمیر خودروی خود را لحظه‌ای دنبال می‌کند.",
  },
  {
    icon: CalendarDays,
    title: "نوبت‌دهی آنلاین",
    desc: "نوبت‌ها بر اساس ساعات کاری و ظرفیت خود تعمیرگاه ثبت می‌شوند؛ دیگر شلوغی پذیرش وجود ندارد.",
  },
  {
    icon: BellRing,
    title: "پیامک اطلاع‌رسانی",
    desc: "اتصال به سامانه پیامکی کاوه‌نگار برای ارسال کد ورود و اطلاع‌رسانی وضعیت به مشتری.",
  },
  {
    icon: MonitorSmartphone,
    title: "بدون نصب نرم‌افزار",
    desc: "فقط با مرورگر روی گوشی، تبلت یا کامپیوتر کار می‌کنید؛ هیچ برنامه‌ای نصب نمی‌کنید و همیشه آخرین نسخه را دارید.",
  },
];

const STEPS = [
  {
    n: "۱",
    title: "ورود به پنل",
    desc: "با حسابی که برای تعمیرگاه شما ساخته می‌شود، از صفحه ورود وارد شوید.",
  },
  {
    n: "۲",
    title: "دوره آزمایشی رایگان",
    desc: "از بخش اشتراک، دوره آزمایشی ۷ روزه را با یک کلیک فعال کنید.",
  },
  {
    n: "۳",
    title: "ثبت اولین پذیرش",
    desc: "مشتری و خودرو را ثبت کنید و اولین پذیرش را ایجاد کنید؛ بقیه‌اش با MyGarage!",
  },
];

const REVIEWS = [
  {
    role: "مدیر تعمیرگاه مجاز",
    text: "دیگر فاکتورها را با دست نمی‌نویسم؛ مشتری هم‌زمان توی پورتال همه‌چیز را می‌بیند. اعتماد مشتری‌ها واقعاً بالا رفته.",
  },
  {
    role: "تعمیرکار برق و جلوبندی",
    text: "پیدا کردن سابقه هر خودرو فقط با پلاک، چند ثانیه‌ای شده. دیگر هیچ خودرویی بدون تاریخچه نمی‌آید.",
  },
  {
    role: "مسئول پذیرش",
    text: "نوبت‌های روز را صبح با موبایل می‌بینم؛ مشتری هم قبل از آمدن می‌داند چه ساعتی بیاید.",
  },
];

const FAQ = [
  {
    q: "برای استفاده از MyGarage باید برنامه‌ای نصب کنم؟",
    a: "نه. MyGarage تحت وب است؛ با هر مرورگری وارد می‌شوید — حتی با اینترنت موبایل ساده. از پذیرش و فاکتور تا پورتال مشتریان همه آنلاین کار می‌کند و همیشه آخرین نسخه در دسترس شماست.",
  },
  {
    q: "اطلاعات تعمیرگاه من کجا ذخیره می‌شود؟",
    a: "روی سرور امن سامانه با پشتیبان‌گیری منظم. دسترسی به داده‌های هر تعمیرگاه فقط با حساب همان تعمیرگاه ممکن است و هیچ داده‌ای بین تعمیرگاه‌ها مشترک نیست.",
  },
  {
    q: "دوره آزمایشی رایگان چطور کار می‌کند؟",
    a: "بعد از ورود، از بخش «اشتراک» درخواست دوره آزمایشی می‌دهید و ۷ روز کامل با تمام امکانات استفاده می‌کنید — بدون پرداخت و بدون کارت بانکی.",
  },
  {
    q: "مشتری‌های من چطور وارد می‌شوند؟",
    a: "از همین صفحه ورود، تب «مشتریان». با شماره موبایلی که در پرونده ثبت شده، کد یکبار مصرف پیامک می‌شود و مشتری وارد پورتال خودش می‌شود.",
  },
  {
    q: "از چه خودروهایی پشتیبانی می‌شود؟",
    a: "MyGarage مخصوص همه تعمیرگاه‌های خودروهای ایرانی و خارجی است؛ نوع خودرو محدودیتی ایجاد نمی‌کند و پرونده هر خودرو با پلاک و شماره شاسی ثبت می‌شود.",
  },
];

const GARAGE_TYPES = [
  "تعمیرگاه مکانیکی",
  "برق و ایسیو",
  "جلوبندی و تعلیق",
  "سیستم گاز و انژکتور",
  "خدمات دوره‌ای و سرویس",
  "تعمیرگاه تخصصی خودروهای خارجی",
];

function toFa(n: number): string {
  return n.toLocaleString("fa-IR");
}

export default function Landing() {
  return (
    <div id="top" className="min-h-screen bg-stone-50 pb-24 text-stone-900">
      {/* ─── نوار بالای صفحه ─── */}
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="MyGarage" className="h-9 w-9 object-contain" />
          <span className="text-lg font-extrabold tracking-tight">MyGarage</span>
        </div>
        <Link
          href="/login"
          className="flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-semibold text-stone-700 transition hover:border-red-500 hover:text-red-700"
        >
          <LogIn className="h-4 w-4" />
          ورود
        </Link>
      </header>

      {/* ─── هیرو ─── */}
      <section className="mx-auto max-w-3xl px-3">
        <div className="relative min-h-[420px] overflow-hidden rounded-3xl shadow-xl md:min-h-[480px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero-garage.png"
            alt="تعمیرگاه خودرو"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/95 via-stone-950/45 to-stone-950/40" />

          <div className="relative flex h-full min-h-[420px] flex-col justify-between p-5 md:min-h-[480px] md:p-7">
            <div className="flex justify-start">
              <span className="rounded-full border border-white/25 bg-stone-900/50 px-4 py-1.5 text-xs text-stone-200 backdrop-blur md:text-sm">
                نرم‌افزار مدیریت تعمیرگاه / پورتال مشتریان / اشتراک
              </span>
            </div>

            <div>
              <h1 className="max-w-xl text-3xl font-extrabold leading-snug text-white md:text-5xl md:leading-snug">
                مدیریت حرفه‌ای
                <span className="text-red-400"> تعمیرگاه خودرو</span>
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-stone-300 md:text-base">
                از پذیرش تا تحویل؛ مشتریان، خودروها، فاکتور و پورتال آنلاین — همه در یک برنامه تحت وب
                که فقط با یک مرورگر کار می‌کند.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-red-500 px-3.5 py-1.5 text-sm font-bold text-stone-950 shadow-lg">
                  <Star className="h-4 w-4 fill-stone-950" />
                  ۷ روز استفاده رایگان
                </span>
                <span className="flex items-center gap-1.5 rounded-full border border-white/25 bg-stone-900/50 px-3.5 py-1.5 text-sm text-stone-200 backdrop-blur">
                  <BadgeCheck className="h-4 w-4 text-red-400" />
                  بدون نصب نرم‌افزار
                </span>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link
                  href="/login"
                  className="rounded-xl bg-red-500 px-6 py-3 text-sm font-bold text-stone-950 shadow-lg shadow-red-500/25 transition hover:bg-red-400 md:text-base"
                >
                  ورود به پنل MyGarage
                </Link>
                <a
                  href="#features"
                  className="rounded-xl border border-white/30 bg-stone-900/40 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-stone-900/70 md:text-base"
                >
                  آشنایی با امکانات
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── ردیف ۳ ویژگی اصلی ─── */}
      <section className="mx-auto max-w-3xl px-4 py-7">
        <div className="grid grid-cols-3 gap-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex flex-col items-center gap-2 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-200 bg-red-50 md:h-16 md:w-16">
                <f.icon className="h-7 w-7 text-red-600 md:h-8 md:w-8" />
              </div>
              <div>
                <div className="text-sm font-bold md:text-base">{f.title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-stone-500 md:text-sm">{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── کارت بزرگ دوره آزمایشی ─── */}
      <section id="trial" className="mx-auto max-w-3xl px-3">
        <div className="rounded-3xl bg-stone-100 p-6 md:p-8">
          <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-3">
            <div className="text-center md:text-right">
              <div className="text-xl font-extrabold text-red-600">{toFa(7)} روز</div>
              <div className="mt-1 text-sm text-stone-500">دسترسی کامل به همه امکانات</div>
            </div>
            <div className="text-center">
              <div className="text-4xl font-black text-stone-900 md:text-5xl">{toFa(0)} تومان</div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-stone-600 shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-red-500" />
                بدون نیاز به کارت بانکی
              </div>
            </div>
            <div className="text-center md:text-left">
              <div className="text-xl font-extrabold text-stone-900">فعال‌سازی آنی</div>
              <div className="mt-1 text-sm text-stone-500">در چند دقیقه، داخل پنل</div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── امکانات ─── */}
      <section id="features" className="mx-auto max-w-3xl px-4 pt-10">
        <h2 className="text-center text-xl font-extrabold text-red-600 md:text-2xl">
          MyGarage چه کارهایی برای شما می‌کند؟
        </h2>

        <div className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-3xl bg-white shadow-sm">
          {CAPABILITIES.map((c) => (
            <div key={c.title} className="flex items-start gap-3 p-4 md:px-6">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50">
                <c.icon className="h-5 w-5 text-red-600" />
              </div>
              <div className="flex-1">
                <div className="font-bold">{c.title}</div>
                <p className="mt-1 text-sm leading-relaxed text-stone-500">{c.desc}</p>
              </div>
              <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-red-500" />
            </div>
          ))}
        </div>
      </section>

      {/* ─── مراحل شروع ─── */}
      <section className="mx-auto max-w-3xl px-4 pt-10">
        <h2 className="text-center text-xl font-extrabold text-red-600 md:text-2xl">
          شروع کار در {toFa(3)} قدم
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-500 text-lg font-black text-stone-950 shadow-md shadow-red-500/30">
                {s.n}
              </div>
              <div className="mt-3 font-bold">{s.title}</div>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-500">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── نظرات ─── */}
      <section className="mx-auto max-w-3xl px-4 pt-10">
        <h2 className="text-center text-xl font-extrabold text-red-600 md:text-2xl">
          تعمیرگاه‌ها چه می‌گویند؟
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
          {REVIEWS.map((r) => (
            <div key={r.role} className="flex flex-col rounded-2xl bg-white p-5 shadow-sm">
              <div className="flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-red-400 text-red-400" />
                ))}
              </div>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-stone-600">«{r.text}»</p>
              <div className="mt-3 flex items-center gap-2 border-t border-stone-100 pt-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-red-100">
                  <Wrench className="h-4 w-4 text-red-700" />
                </div>
                <div className="text-xs font-semibold text-stone-500">{r.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── مناسبت برای ─── */}
      <section className="mx-auto max-w-3xl px-4 pt-10">
        <h2 className="text-center text-xl font-extrabold text-red-600 md:text-2xl">
          مناسب برای هر نوع تعمیرگاه
        </h2>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {GARAGE_TYPES.map((t) => (
            <span
              key={t}
              className="rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-600 shadow-sm"
            >
              {t}
            </span>
          ))}
        </div>
      </section>

      {/* ─── سوالات متداول ─── */}
      <section id="faq" className="mx-auto max-w-3xl px-3 pt-10">
        <div className="rounded-3xl bg-stone-100 p-4 md:p-6">
          <h2 className="px-2 text-center text-lg font-extrabold text-stone-900 md:text-xl">
            سوالات متداول
          </h2>
          <div className="mt-4 space-y-2.5">
            {FAQ.map((f) => (
              <details
                key={f.q}
                className="group rounded-2xl bg-white px-4 py-3 shadow-sm open:shadow-md"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-stone-800 md:text-base [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700 transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 border-t border-stone-100 pt-3 text-sm leading-relaxed text-stone-500">
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ─── فوتر ─── */}
      <footer className="mx-auto mt-10 max-w-3xl px-4">
        <div className="rounded-t-3xl bg-stone-900 p-6 text-center text-stone-400">
          <div className="flex items-center justify-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="MyGarage" className="h-8 w-8 object-contain" />
            <span className="text-lg font-extrabold text-white">MyGarage</span>
          </div>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed">
            نرم‌افزار مدیریت تعمیرگاه خودرو — مشتریان، پذیرش، فاکتور و پورتال مشتریان، همه در یک برنامه
          </p>
          <div className="mt-4 flex items-center justify-center gap-4 text-xs">
            <Link href="/login" className="font-semibold text-red-400 hover:text-red-300">
              ورود به پنل
            </Link>
            <span className="text-stone-600">|</span>
            <a href="#faq" className="hover:text-stone-200">
              سوالات متداول
            </a>
            <span className="text-stone-600">|</span>
            <a href="#features" className="hover:text-stone-200">
              امکانات
            </a>
          </div>
          <div className="mt-4 border-t border-stone-800 pt-4 text-[11px] text-stone-500">
            © {toFa(1405)} MyGarage — تمام حقوق محفوظ است.
          </div>
        </div>
      </footer>

      {/* ─── نوار ثابت پایین ─── */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 p-3">
          <Link
            href="/login"
            className="flex-1 rounded-full bg-red-500 py-3.5 text-center text-base font-bold text-stone-950 shadow-lg shadow-red-500/30 transition hover:bg-red-400"
          >
            ورود به پنل MyGarage
          </Link>
          <a
            href="#top"
            aria-label="بازگشت به بالا"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-600 transition hover:border-red-500 hover:text-red-600"
          >
            <ArrowUp className="h-5 w-5" />
          </a>
        </div>
      </div>
    </div>
  );
}
