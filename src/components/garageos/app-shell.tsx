"use client";

// پوسته اصلی برنامه — سایدبار، سربرگ و جابه‌جایی بین بخش‌ها (SPA)

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Wrench,
  LayoutDashboard,
  Building2,
  Layers,
  ReceiptText,
  CalendarClock,
  Car,
  ClipboardList,
  Package,
  Settings,
  LifeBuoy,
  Users,
  LogOut,
  Menu,
  CreditCard,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/actions";
import type { SessionUserDTO } from "@/lib/types";
import SyncHeartbeat from "@/components/garageos/sync-heartbeat";

type NavItem = { key: string; label: string; icon: ReactNode };

const ADMIN_NAV: NavItem[] = [
  { key: "dashboard", label: "داشبورد", icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: "garages", label: "تعمیرگاه‌ها", icon: <Building2 className="h-4 w-4" /> },
  { key: "plans", label: "پلن‌های اشتراک", icon: <Layers className="h-4 w-4" /> },
  { key: "subscriptions", label: "اشتراک‌ها و پرداخت‌ها", icon: <ReceiptText className="h-4 w-4" /> },
  { key: "customers", label: "مشتریان پورتال", icon: <Users className="h-4 w-4" /> },
  { key: "support", label: "پشتیبانی کلی", icon: <LifeBuoy className="h-4 w-4" /> },
];

const GARAGE_NAV: NavItem[] = [
  { key: "dashboard", label: "داشبورد", icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: "bookings", label: "رزروهای مشتریان", icon: <CalendarClock className="h-4 w-4" /> },
  { key: "vehicles", label: "خودروها", icon: <Car className="h-4 w-4" /> },
  { key: "intakes", label: "پذیرش خودرو", icon: <ClipboardList className="h-4 w-4" /> },
  { key: "financial", label: "اسناد مالی و انبار", icon: <ReceiptText className="h-4 w-4" /> },
  { key: "parts", label: "قطعات و خدمات", icon: <Package className="h-4 w-4" /> },
  { key: "settings", label: "تنظیمات تعمیرگاه", icon: <Settings className="h-4 w-4" /> },
  { key: "support", label: "پشتیبانی", icon: <LifeBuoy className="h-4 w-4" /> },
  { key: "subscription", label: "اشتراک و تمدید", icon: <CreditCard className="h-4 w-4" /> },
];

export default function AppShell({
  user,
  navKey,
  views,
}: {
  user: SessionUserDTO;
  navKey: "admin" | "garage";
  views: Record<string, ReactNode>;
}) {
  const router = useRouter();
  const nav = navKey === "admin" ? ADMIN_NAV : GARAGE_NAV;
  const [active, setActive] = useState(nav[0].key);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const roleLabel =
    user.role === "SUPER_ADMIN"
      ? "مدیر کل سیستم"
      : user.role === "GARAGE_ADMIN"
        ? "مدیر تعمیرگاه"
        : "کارمند تعمیرگاه";

  function go(key: string) {
    setActive(key);
    setMobileNavOpen(false);
  }

  async function handleLogout() {
    setLoggingOut(true);
    await logoutAction();
    window.location.assign("/");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* برند */}
      <div className="flex items-center gap-3 px-5 py-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="MyGarage" className="h-10 w-10 shrink-0" />
        <div>
          <p className="text-base font-extrabold text-white">MyGarage</p>
          <p className="text-[11px] text-stone-400">سیستم مدیریت تعمیرگاه</p>
        </div>
      </div>

      {/* منو */}
      <nav className="flex-1 space-y-1 px-3 py-2">
        {nav.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => go(item.key)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active === item.key
                ? "bg-red-600 text-white shadow-md shadow-red-900/30"
                : "text-stone-300 hover:bg-stone-800 hover:text-white"
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      {/* کاربر و خروج */}
      <div className="border-t border-stone-800 p-4">
        <p className="text-sm font-semibold text-stone-100">{user.fullName}</p>
        <p className="mb-3 text-xs text-stone-400">{roleLabel}</p>
        <Button
          variant="outline"
          size="sm"
          className="w-full border-stone-700 bg-transparent text-stone-300 hover:bg-stone-800 hover:text-white"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          <LogOut className="h-4 w-4" />
          {loggingOut ? "در حال خروج..." : "خروج از حساب"}
        </Button>
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="flex min-h-screen bg-stone-100">
      {/* سایدبار دسکتاپ */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 bg-stone-900 lg:block">
        {sidebarContent}
      </aside>

      {/* بخش اصلی */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* سربرگ موبایل */}
        <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600">
              <Wrench className="h-4 w-4 text-white" />
            </div>
            <span className="font-extrabold text-stone-800">MyGarage</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              disabled={loggingOut}
              className="text-stone-500"
            >
              <LogOut className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMobileNavOpen((v) => !v)}
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* منوی موبایل */}
        {mobileNavOpen && (
          <div className="border-b bg-stone-900 p-2 lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              {nav.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => go(item.key)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                    active === item.key
                      ? "bg-red-600 text-white"
                      : "text-stone-300 hover:bg-stone-800"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* محتوای فعال */}
        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-6xl">{views[active]}</div>
        </main>

        {/* فوتر چسبان */}
        <footer className="mt-auto border-t bg-white py-3 text-center text-xs text-stone-400">
          MyGarage — سیستم مدیریت تعمیرگاه خودرو
        </footer>
      </div>
    </div>
  );
}

// ---------- دروازه دسترسی (پنل قفل‌شده: بلاک مدیر یا نبود اشتراک فعال) ----------

export function AccessGate({
  user,
  blocked,
  reason,
  hasActive,
  daysLeft,
  children,
}: {
  user: SessionUserDTO;
  blocked: boolean;
  reason: string | null;
  hasActive: boolean;
  daysLeft: number | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    await logoutAction();
    window.location.assign("/");
  }

  const banner = blocked
    ? {
        cls: "border-red-200 bg-red-50 text-red-800",
        icon: <ShieldAlert className="h-5 w-5 shrink-0" />,
        title: "دسترسی شما توسط مدیر سیستم قطع شده است",
        desc: reason ?? "لطفاً با پشتیبانی تماس بگیرید.",
      }
    : {
        cls: "border-red-200 bg-red-50 text-red-800",
        icon: <Lock className="h-5 w-5 shrink-0" />,
        title: hasActive
          ? "دوره اشتراک شما به پایان رسیده است"
          : "دسترسی به پنل نیازمند اشتراک فعال است",
        desc:
          daysLeft !== null && daysLeft < 0
            ? `اشتراک شما ${Math.abs(daysLeft).toLocaleString("fa-IR")} روز پیش منقضی شده است. برای بازگشت دسترسی، پلن موردنظر را تهیه کنید.`
            : "برای فعال‌سازی پنل، یکی از پلن‌های زیر را تهیه کنید. پس از تأیید واریزی توسط مدیر، دسترسی شما باز می‌گردد.",
      };

  return (
    <div dir="rtl" className="flex min-h-screen flex-col bg-stone-100">
      {/* سربرگ */}
      <header className="sticky top-0 z-40 border-b bg-stone-900">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600">
              <Wrench className="h-4.5 w-4.5 text-white" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-white">MyGarage</p>
              <p className="text-[10px] text-stone-400">{user.garageName ?? "پنل تعمیرگاه"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-stone-100">{user.fullName}</p>
              <p className="text-[10px] text-stone-400">
                {user.role === "GARAGE_ADMIN" ? "مدیر تعمیرگاه" : "کارمند تعمیرگاه"}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="border-stone-700 bg-transparent text-stone-300 hover:bg-stone-800 hover:text-white"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              <LogOut className="h-4 w-4" />
              خروج
            </Button>
          </div>
        </div>
      </header>

      {/* بنر وضعیت */}
      <div className="mx-auto w-full max-w-6xl px-4 pt-5">
        <div className={`flex items-start gap-3 rounded-xl border p-4 ${banner.cls}`}>
          {banner.icon}
          <div>
            <p className="text-sm font-bold">{banner.title}</p>
            <p className="mt-0.5 text-xs leading-5">{banner.desc}</p>
          </div>
        </div>
      </div>

      {/* محتوا: فقط بخش اشتراک فعال است */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>

      <footer className="mt-auto border-t bg-white py-3 text-center text-xs text-stone-400">
        MyGarage — سیستم مدیریت تعمیرگاه خودرو
      </footer>

      {/* نقطهٔ وضعیت همگام‌سازی — فقط در حالت نسخهٔ ویندوزی/محلی دیده می‌شود */}
      <SyncHeartbeat />
    </div>
  );
}
