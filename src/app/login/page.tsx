import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import { getSessionPortal } from "@/lib/portal-auth";
import LoginScreen from "@/components/garageos/login-screen";

export const dynamic = "force-dynamic";

// صفحه ورود — اگر کاربر قبلاً وارد شده باشد، مستقیم به مقصد می‌رود
// ?next=/g/<slug>: پس از ورود، بازدیدکننده به صفحه اختصاصی تعمیرگاه برمی‌گردد
// ساب‌دامنه‌ها: admin.<دامنه> → صفحه ورود معمولی؛ portal.<دامنه> → تب مشتریان
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  // فقط مسیرهای داخلی مجاز است (جلوگیری از open redirect)
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const forcedView = (await headers()).get("x-mg-view") ?? "";

  const portal = await getSessionPortal();
  if (portal) redirect(target);

  const user = await getSessionUser();
  if (user) redirect(target);

  return <LoginScreen initialTab={forcedView === "portal" ? "customer" : undefined} />;
}
