import { NextRequest, NextResponse } from "next/server";

// جداسازی بخش‌ها با ساب‌دامنه (هر بخش یک درب جدا):
//   admin.<دامنه>  → فقط پنل مدیر سامانه (بدون لندینگ؛ فقط صفحه ورود و پنل ادمین)
//   portal.<دامنه> → فقط پورتال مشتریان (ورود مشتری با تب مشتریان باز می‌شود)
//   panel.<دامنه>  → درب تعمیرگاه‌ها (مستقیم صفحه ورود پرسنل؛ بدون لندینگ)
// برنامه از طریق هدر x-mg-view می‌فهمد کاربر از کدام درب وارد شده است.
// nginx باید Host و X-Forwarded-Host را به برنامه پاس بدهد.

export function proxy(request: NextRequest) {
  const rawHost =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const host = rawHost.toLowerCase().split(":")[0];

  let view = "";
  if (host === "admin" || host.startsWith("admin.")) view = "admin";
  else if (host === "portal" || host.startsWith("portal.")) view = "portal";
  else if (host === "panel" || host.startsWith("panel.")) view = "panel";

  if (!view) return NextResponse.next();

  const headers = new Headers(request.headers);
  headers.set("x-mg-view", view);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/", "/login"],
};
