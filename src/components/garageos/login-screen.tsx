"use client";

// صفحه ورود MyGarage — پنل تعمیرگاه‌ها + پورتال مشتریان (رمز عبور یا کد یکبار مصرف)

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  ShieldCheck,
  Building2,
  UserCog,
  User,
  Phone,
  UserPlus,
  KeyRound,
  MessageSquare,
  PhoneCall,
  ArrowRight,
  RefreshCw,
  SquarePen,
  Check,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FlipCard, GLASS_CARD, PasswordMeter } from "@/components/garageos/glass-flip-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { garageRegisterAction, loginAction } from "@/app/actions";
import {
  portalLogin,
  portalRegister,
  portalRequestOtp,
  portalVerifyOtp,
} from "@/app/portal-actions";

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function toFaDigits(s: string): string {
  return s.replace(/\d/g, (d) => FA_DIGITS[+d]);
}

function maskPhone(p: string): string {
  if (p.length !== 11) return toFaDigits(p);
  return toFaDigits(`${p.slice(0, 4)}•••${p.slice(7)}`);
}

/** ثانیه به شکل ۰۲:۴۷ */
function faClock(sec: number): string {
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return toFaDigits(`${mm}:${ss}`);
}

export default function LoginScreen({
  initialError,
  initialTab,
}: {
  initialError?: string;
  initialTab?: "staff" | "customer";
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"staff" | "customer">(initialTab ?? "staff");

  return (
    <div
      dir="rtl"
      className="flex min-h-screen items-center justify-center bg-gradient-to-br from-stone-900 via-stone-800 to-red-950 p-4"
    >
      <div className="w-full max-w-md">
        {/* لوگو و عنوان */}
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="MyGarage"
            className="mx-auto mb-4 h-24 w-24 drop-shadow-[0_10px_30px_rgba(217,119,6,0.35)]"
          />
          <h1 className="text-2xl font-extrabold text-white">MyGarage</h1>
          <p className="mt-2 text-sm text-stone-300">
            سیستم مدیریت تعمیرگاه خودرو — نسخه اشتراکی
          </p>
        </div>

        {/* انتخاب بخش */}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab("staff")}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
              tab === "staff"
                ? "bg-white text-stone-900 shadow-lg"
                : "border border-stone-700 bg-stone-900/60 text-stone-300 hover:bg-stone-800"
            }`}
          >
            <Building2 className="h-4 w-4" />
            پنل تعمیرگاه‌ها
          </button>
          <button
            type="button"
            onClick={() => setTab("customer")}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
              tab === "customer"
                ? "bg-white text-stone-900 shadow-lg"
                : "border border-stone-700 bg-stone-900/60 text-stone-300 hover:bg-stone-800"
            }`}
          >
            <User className="h-4 w-4" />
            پورتال مشتریان
          </button>
        </div>

        {tab === "staff" ? <StaffLogin router={router} initialError={initialError} /> : <CustomerLogin router={router} />}
      </div>
    </div>
  );
}

function StaffLogin({
  router,
  initialError,
}: {
  router: ReturnType<typeof useRouter>;
  initialError?: string;
}) {
  const [flipped, setFlipped] = useState(false); // false=ورود / true=ثبت‌نام تعمیرگاه
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<"login" | "register" | null>(null);

  // فیلدهای ثبت‌نام تعمیرگاه
  const [garageName, setGarageName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [regPassword, setRegPassword] = useState("");

  async function submit() {
    setError(null);
    setBusy(true);
    const result = await loginAction(username, password);
    setBusy(false);
    if (result.ok) {
      setSuccess("login");
      setTimeout(() => window.location.assign("/"), 500);
    } else {
      setError(result.message ?? "ورود ناموفق بود.");
    }
  }

  async function submitRegister() {
    setError(null);
    setBusy(true);
    const result = await garageRegisterAction({
      garageName,
      ownerName,
      phone: regPhone,
      address: regAddress,
      password: regPassword,
    });
    setBusy(false);
    if (result.ok) {
      setSuccess("register");
      setTimeout(() => window.location.assign("/"), 500);
    } else {
      setError(result.message ?? "ثبت‌نام ناموفق بود.");
    }
  }

  const submitBtnCls = (kind: "login" | "register") =>
    success === kind
      ? "w-full bg-emerald-600 hover:bg-emerald-600"
      : "w-full bg-red-600 hover:bg-red-700";

  return (
    <>
      <FlipCard
        flipped={flipped}
        front={
          <div className={GLASS_CARD}>
            <div className="mb-3 flex justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-orange-600 shadow-lg shadow-red-600/30">
                <Building2 className="h-7 w-7 text-white" />
              </div>
            </div>
            <h2 className="text-center text-lg font-extrabold text-stone-900">ورود پرسنل تعمیرگاه</h2>
            <p className="mt-1 text-center text-sm text-stone-600">
              نام کاربری یا شماره موبایل مدیر و رمز عبور خود را وارد کنید.
            </p>

            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-sm font-medium text-stone-700">
                  نام کاربری یا شماره موبایل
                </Label>
                <Input
                  id="username"
                  dir="ltr"
                  className="text-left"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin یا 09121234567"
                  autoComplete="username"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-sm font-medium text-stone-700">
                  رمز عبور
                </Label>
                <Input
                  id="password"
                  dir="ltr"
                  className="text-left"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" className={submitBtnCls("login")} disabled={busy || !!success}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : success === "login" ? (
                  <>
                    <Check className="h-4 w-4" />
                    ورود موفق
                  </>
                ) : (
                  "ورود به پنل"
                )}
              </Button>
            </form>

            <div className="mt-4 flex items-center justify-between text-sm">
              <button
                type="button"
                className="flex items-center gap-1 font-medium text-red-700 hover:underline"
                onClick={() => {
                  setFlipped(true);
                  setError(null);
                }}
              >
                <Wrench className="h-4 w-4" />
                تعمیرگاه جدید هستید؟ ثبت‌نام کنید
              </button>
              <span className="flex items-center gap-1 text-xs text-stone-400">
                <Phone className="h-3 w-3" />
                ورود با موبایل مدیر
              </span>
            </div>
          </div>
        }
        back={
          <div className={GLASS_CARD}>
            <div className="mb-3 flex justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-indigo-600/30">
                <Wrench className="h-7 w-7 text-white" />
              </div>
            </div>
            <h2 className="text-center text-lg font-extrabold text-stone-900">ثبت‌نام تعمیرگاه جدید</h2>
            <p className="mt-1 text-center text-sm text-stone-600">
              تعمیرگاه خود را ثبت کنید؛ دوره تستی هفتگی رایگان فعال می‌شود و همان لحظه وارد پنل می‌شوید.
            </p>

            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                submitRegister();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="garageName" className="text-sm font-medium text-stone-700">
                  نام تعمیرگاه
                </Label>
                <Input
                  id="garageName"
                  value={garageName}
                  onChange={(e) => setGarageName(e.target.value)}
                  placeholder="مثلاً تعمیرگاه تخصصی پارس"
                  autoComplete="organization"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ownerName" className="text-sm font-medium text-stone-700">
                  نام و نام خانوادگی مدیر
                </Label>
                <Input
                  id="ownerName"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="مثلاً اکبر محمدی"
                  autoComplete="name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="regPhone" className="text-sm font-medium text-stone-700">
                  شماره موبایل مدیر <span className="text-xs text-stone-400">(نام کاربری شما)</span>
                </Label>
                <Input
                  id="regPhone"
                  dir="ltr"
                  className="text-left"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="09121234567"
                  inputMode="tel"
                  autoComplete="tel"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="regAddress" className="text-sm font-medium text-stone-700">
                  آدرس <span className="text-xs text-stone-400">(اختیاری)</span>
                </Label>
                <Input
                  id="regAddress"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="مثلاً کرج، جاده مخصوص، کیلومتر ۸"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="regPassword" className="text-sm font-medium text-stone-700">
                  رمز عبور
                </Label>
                <Input
                  id="regPassword"
                  dir="ltr"
                  className="text-left"
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="حداقل ۶ نویسه"
                  autoComplete="new-password"
                />
                <PasswordMeter value={regPassword} />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" className={submitBtnCls("register")} disabled={busy || !!success}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : success === "register" ? (
                  <>
                    <Check className="h-4 w-4" />
                    حساب ساخته شد
                  </>
                ) : (
                  <>
                    <Wrench className="h-4 w-4" />
                    ثبت‌نام و ورود به پنل
                  </>
                )}
              </Button>
            </form>

            <p className="mt-3 text-center text-[11px] text-stone-400">
              دوره تستی هفتگی رایگان — بدون نیاز به کارت بانکی؛ هر زمان خواستید پلن بخرید.
            </p>

            <div className="mt-3 flex items-center justify-between text-sm">
              <button
                type="button"
                className="flex items-center gap-1 font-medium text-red-700 hover:underline"
                onClick={() => {
                  setFlipped(false);
                  setError(null);
                }}
              >
                <Building2 className="h-4 w-4" />
                حساب دارید؟ وارد شوید
              </button>
              <span className="flex items-center gap-1 text-xs text-stone-400">
                <Phone className="h-3 w-3" />
                ثبت‌نام با موبایل مدیر
              </span>
            </div>
          </div>
        }
      />
    </>
  );
}

// ================== پورتال مشتریان ==================

function CustomerLogin({ router }: { router: ReturnType<typeof useRouter> }) {
  const [mode, setMode] = useState<"login" | "register" | "otp">("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<"login" | "register" | null>(null);

  async function submitLogin() {
    setError(null);
    setBusy(true);
    const result = await portalLogin({ phone, password });
    setBusy(false);
    if (result.ok) {
      setSuccess("login");
      setTimeout(() => window.location.assign("/"), 500);
    } else {
      setError(result.message ?? "ورود ناموفق بود.");
    }
  }

  async function submitRegister() {
    setError(null);
    setBusy(true);
    const result = await portalRegister({ fullName, phone, password });
    setBusy(false);
    if (result.ok) {
      setSuccess("register");
      setTimeout(() => window.location.assign("/"), 500);
    } else {
      setError(result.message ?? "ثبت‌نام ناموفق بود.");
    }
  }

  if (mode === "otp") {
    return (
      <OtpLogin
        phone={phone}
        setPhone={setPhone}
        onBack={() => {
          setMode("login");
          setError(null);
        }}
        onDone={() => window.location.assign("/")}
      />
    );
  }

  const submitBtnCls = (kind: "login" | "register") =>
    success === kind
      ? "w-full bg-emerald-600 hover:bg-emerald-600"
      : "w-full bg-red-600 hover:bg-red-700";

  return (
    <FlipCard
      flipped={mode === "register"}
      front={
        <div className={GLASS_CARD}>
          <div className="mb-3 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-indigo-600/30">
              <User className="h-7 w-7 text-white" />
            </div>
          </div>
          <h2 className="text-center text-lg font-extrabold text-stone-900">ورود مشتریان</h2>
          <p className="mt-1 text-center text-sm text-stone-600">
            با شماره موبایل و رمز عبور خود وارد شوید؛ نوبت رزرو کنید و وضعیت خودروی خود را ببینید.
          </p>

          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="phone" className="text-sm font-medium text-stone-700">
                شماره موبایل
              </Label>
              <Input
                id="phone"
                dir="ltr"
                className="text-left"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09121234567"
                inputMode="tel"
                autoComplete="tel"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="portal-password" className="text-sm font-medium text-stone-700">
                رمز عبور
              </Label>
              <Input
                id="portal-password"
                dir="ltr"
                className="text-left"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <Button type="submit" className={submitBtnCls("login")} disabled={busy || !!success}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : success === "login" ? (
                <>
                  <Check className="h-4 w-4" />
                  ورود موفق
                </>
              ) : (
                "ورود به پورتال"
              )}
            </Button>
          </form>

          {success !== "login" && (
            <button
              type="button"
              onClick={() => {
                setMode("otp");
                setError(null);
              }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 transition hover:bg-red-100"
            >
              <KeyRound className="h-4 w-4" />
              ورود بدون رمز عبور — کد پیامکی یا تماس تلفنی
            </button>
          )}

          <div className="mt-3 flex items-center justify-between text-sm">
            <button
              type="button"
              className="flex items-center gap-1 font-medium text-red-700 hover:underline"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
            >
              <UserPlus className="h-4 w-4" />
              حساب ندارید؟ ثبت‌نام کنید
            </button>
            <span className="flex items-center gap-1 text-xs text-stone-400">
              <Phone className="h-3 w-3" />
              ورود با موبایل
            </span>
          </div>
        </div>
      }
      back={
        <div className={GLASS_CARD}>
          <div className="mb-3 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-teal-600/30">
              <UserPlus className="h-7 w-7 text-white" />
            </div>
          </div>
          <h2 className="text-center text-lg font-extrabold text-stone-900">ثبت‌نام مشتری جدید</h2>
          <p className="mt-1 text-center text-sm text-stone-600">
            با شماره موبایل حساب بسازید تا بتوانید نوبت رزرو کنید و خودروهایتان را مدیریت کنید.
          </p>

          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitRegister();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="fullName" className="text-sm font-medium text-stone-700">
                نام و نام خانوادگی
              </Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً امیر حسینی"
                autoComplete="name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone" className="text-sm font-medium text-stone-700">
                شماره موبایل
              </Label>
              <Input
                id="phone"
                dir="ltr"
                className="text-left"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09121234567"
                inputMode="tel"
                autoComplete="tel"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="portal-password" className="text-sm font-medium text-stone-700">
                رمز عبور
              </Label>
              <Input
                id="portal-password"
                dir="ltr"
                className="text-left"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="حداقل ۶ نویسه"
                autoComplete="new-password"
              />
              <PasswordMeter value={password} />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <Button type="submit" className={submitBtnCls("register")} disabled={busy || !!success}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : success === "register" ? (
                <>
                  <Check className="h-4 w-4" />
                  حساب ساخته شد
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  ثبت‌نام مشتری
                </>
              )}
            </Button>
          </form>

          <div className="mt-3 flex items-center justify-between text-sm">
            <button
              type="button"
              className="flex items-center gap-1 font-medium text-red-700 hover:underline"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
            >
              <User className="h-4 w-4" />
              حساب دارید؟ وارد شوید
            </button>
            <span className="flex items-center gap-1 text-xs text-stone-400">
              <Phone className="h-3 w-3" />
              ثبت‌نام با موبایل
            </span>
          </div>
        </div>
      }
    />
  );
}

// ================== ورود با کد یکبار مصرف ==================

function OtpLogin({
  phone,
  setPhone,
  onBack,
  onDone,
}: {
  phone: string;
  setPhone: (v: string) => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [channel, setChannel] = useState<"sms" | "voice">("sms");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expiresAt, setExpiresAt] = useState(0); // epoch ms
  const [resendAt, setResendAt] = useState(0); // epoch ms
  const [nowTick, setNowTick] = useState(Date.now());

  // تیک ثانیه‌شمار هنگام نمایش مرحله کد
  useEffect(() => {
    if (step !== "code") return;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  const secsLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt - nowTick) / 1000)) : 0;
  const resendLeft = resendAt ? Math.max(0, Math.ceil((resendAt - nowTick) / 1000)) : 0;

  async function requestOtp() {
    setError(null);
    setInfo(null);
    setBusy(true);
    const res = await portalRequestOtp({ phone, channel });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "ارسال کد ناموفق بود.");
      return;
    }
    setStep("code");
    setCode("");
    setDemoCode(res.code ?? null);
    setExpiresAt(Date.now() + (res.expiresIn ?? 180) * 1000);
    setResendAt(Date.now() + (res.resendAfter ?? 60) * 1000);
    setInfo(res.message ?? null);
  }

  async function verifyOtp(value: string) {
    if (busy) return;
    setError(null);
    setBusy(true);
    const res = await portalVerifyOtp({ phone, code: value });
    setBusy(false);
    if (res.ok) {
      onDone();
      return;
    }
    setError(res.message ?? "کد تأیید نشد.");
    setCode("");
  }

  // ---------- مرحله ۱: شماره و روش ارسال ----------

  if (step === "phone") {
    return (
      <div className={GLASS_CARD}>
        <button
          type="button"
          onClick={onBack}
          className="mb-3 flex items-center gap-1 text-xs text-stone-500 hover:text-stone-700"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          بازگشت به ورود با رمز عبور
        </button>
        <h2 className="flex items-center gap-2 text-lg font-bold text-stone-800">
          <KeyRound className="h-5 w-5 text-red-600" />
          ورود با کد یکبار مصرف
        </h2>
        <p className="mt-1 text-sm text-stone-500">
          شماره موبایل حساب خود را وارد کنید؛ کد ورود با پیامک یا تماس تلفنی برای شما ارسال می‌شود.
        </p>

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) requestOtp();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="otp-phone" className="text-sm font-medium text-stone-700">
              شماره موبایل
            </Label>
            <Input
              id="otp-phone"
              dir="ltr"
              className="text-left tracking-widest"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09121234567"
              inputMode="tel"
              autoComplete="tel"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-medium text-stone-700">روش دریافت کد</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannel("sms")}
                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 px-3 py-3 transition ${
                  channel === "sms"
                    ? "border-red-600 bg-red-50 text-red-800"
                    : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                }`}
              >
                <MessageSquare className="h-5 w-5" />
                <span className="text-sm font-bold">پیامک</span>
                <span className="text-[11px] opacity-80">دریافت کد با SMS</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel("voice")}
                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 px-3 py-3 transition ${
                  channel === "voice"
                    ? "border-red-600 bg-red-50 text-red-800"
                    : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                }`}
              >
                <PhoneCall className="h-5 w-5" />
                <span className="text-sm font-bold">تماس تلفنی</span>
                <span className="text-[11px] opacity-80">خواندن کد با تماس</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <Button
            type="submit"
            className="w-full bg-red-600 hover:bg-red-700"
            disabled={busy}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "دریافت کد ورود"}
          </Button>
        </form>
      </div>
    );
  }

  // ---------- مرحله ۲: واردکردن کد ----------

  return (
    <div className={GLASS_CARD}>
      <button
        type="button"
        onClick={() => {
          setStep("phone");
          setError(null);
          setInfo(null);
          setCode("");
          setDemoCode(null);
        }}
        className="mb-3 flex items-center gap-1 text-xs text-stone-500 hover:text-stone-700"
      >
        <ArrowRight className="h-3.5 w-3.5" />
        تغییر شماره یا روش ارسال
      </button>

      <h2 className="flex items-center gap-2 text-lg font-bold text-stone-800">
        <KeyRound className="h-5 w-5 text-red-600" />
        کد ورود را وارد کنید
      </h2>
      <p className="mt-1 text-sm text-stone-500">
        کد ۶ رقمی ارسال‌شده به{" "}
        <span className="font-bold text-stone-700" dir="ltr">
          {maskPhone(phone)}
        </span>{" "}
        را وارد کنید.
      </p>

      {/* حالت آزمایشی: کد روی صفحه نمایش داده می‌شود */}
      {demoCode && (
        <button
          type="button"
          onClick={() => setCode(demoCode)}
          className="mt-4 w-full rounded-xl border border-red-300 bg-red-50 p-3 text-right transition hover:bg-red-100"
        >
          <p className="text-xs font-bold text-red-800">
            حالت آزمایشی — سرویس پیامک هنوز تنظیم نشده است
          </p>
          <p className="mt-1 text-xs text-red-700">
            کد شما:{" "}
            <code dir="ltr" className="text-base font-extrabold tracking-[0.3em] text-red-900">
              {demoCode}
            </code>
          </p>
          <p className="mt-1 text-[11px] text-red-600">
            برای فعال‌سازی پیامک واقعی، کلید API کاوه‌نگار را در پنل مدیر کل وارد کنید. (کلیک = پر شدن خودکار)
          </p>
        </button>
      )}

      <div className="mt-5">
        <OtpBoxes
          value={code}
          onChange={setCode}
          onComplete={(v) => verifyOtp(v)}
          disabled={busy}
        />
      </div>

      {/* تایمر اعتبار و ارسال مجدد */}
      <div className="mt-4 flex items-center justify-between text-xs">
        <span className={secsLeft > 0 ? "text-stone-500" : "font-bold text-red-600"}>
          {secsLeft > 0 ? `اعتبار کد: ${faClock(secsLeft)}` : "کد منقضی شد؛ دوباره درخواست کنید."}
        </span>
        <button
          type="button"
          disabled={resendLeft > 0 || busy}
          onClick={requestOtp}
          className="flex items-center gap-1 font-medium text-red-700 hover:underline disabled:text-stone-400 disabled:no-underline"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
          {resendLeft > 0 ? `ارسال مجدد تا ${faClock(resendLeft)}` : "ارسال مجدد کد"}
        </button>
      </div>

      {info && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {info}
        </div>
      )}
      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Button
        type="button"
        onClick={() => verifyOtp(code)}
        className="mt-4 w-full bg-red-600 hover:bg-red-700"
        disabled={busy || code.length !== 6}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <>
            <SquarePen className="h-4 w-4" />
            تأیید و ورود
          </>
        )}
      </Button>
    </div>
  );
}

// ================== جعبه‌های کد ۶ رقمی ==================

function faToDigit(ch: string): string {
  const fa = "۰۱۲۳۴۵۶۷۸۹";
  const ar = "٠١٢٣٤٥٦٧٨٩";
  const i = fa.indexOf(ch) !== -1 ? fa.indexOf(ch) : ar.indexOf(ch);
  if (i >= 0) return String(i);
  return /\d/.test(ch) ? ch : "";
}

function OtpBoxes({
  value,
  onChange,
  onComplete,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete: (v: string) => void;
  disabled?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  function setDigitAt(i: number, d: string): string {
    // مقدار جدید: جایگزینی در موقعیت i (اگر فراتر از طول فعلی بود، الحاق)
    let next: string;
    if (d === "") {
      next = value.slice(0, i) + value.slice(i + 1);
    } else if (i >= value.length) {
      next = (value + d).slice(0, 6);
    } else {
      next = value.slice(0, i) + d + value.slice(i + 1);
    }
    next = next.slice(0, 6);
    onChange(next);
    return next;
  }

  function handleChange(i: number, raw: string) {
    if (disabled) return;
    const digits = raw
      .split("")
      .map(faToDigit)
      .filter((d) => d !== "")
      .join("");
    if (digits.length === 0) {
      const next = value.slice(0, i) + value.slice(i + 1);
      onChange(next);
      return;
    }
    if (digits.length === 1) {
      const next = setDigitAt(i, digits);
      if (i < 5 && next) refs.current[Math.min(i + 1, next.length)]?.focus();
      if (next.length === 6) onComplete(next);
      return;
    }
    // چند رقم همزمان (paste یا ورود سریع) — از موقعیت i پر می‌شود
    const chars = value.split("");
    while (chars.length < i) chars.push("");
    for (let k = 0; k < digits.length && i + k < 6; k++) chars[i + k] = digits[k];
    const next = chars.join("").slice(0, 6);
    onChange(next);
    refs.current[Math.min(i + digits.length, 5)]?.focus();
    if (next.length === 6) onComplete(next);
  }

  function handleKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value.length === 0) return;
      if (i < value.length) {
        // حذف رقم همین خانه (رقم‌های بعدی شیفت می‌شوند)
        onChange(value.slice(0, i) + value.slice(i + 1));
      } else {
        // خانه خالی است → حذف رقم آخر و فوکوس روی آن
        const lastIndex = value.length - 1;
        onChange(value.slice(0, lastIndex));
        refs.current[lastIndex]?.focus();
      }
    } else if (e.key === "ArrowLeft" && i > 0) {
      e.preventDefault();
      refs.current[i - 1]?.focus();
    } else if (e.key === "ArrowRight" && i < 5) {
      e.preventDefault();
      refs.current[i + 1]?.focus();
    }
  }

  return (
    <div dir="ltr" className="flex items-center justify-center gap-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={6}
          disabled={disabled}
          value={value[i] ?? ""}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={(e) => e.currentTarget.select()}
          className="h-12 w-10 rounded-xl border-2 border-stone-200 bg-white text-center text-lg font-extrabold text-stone-800 shadow-sm transition focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/20 disabled:opacity-60 sm:h-14 sm:w-11"
        />
      ))}
    </div>
  );
}
