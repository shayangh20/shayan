// تشخیص دستگاه از روی User-Agent — مشترک بین نشست تعمیرگاه و نشست پورتال مشتری

import { headers } from "next/headers";

/** برچسب خوانای دستگاه از روی User-Agent (بدون وابستگی خارجی) */
export function deviceLabelFrom(ua: string | null): string | null {
  if (!ua) return null;
  const u = ua.toLowerCase();
  let device = "دستگاه ناشناس";
  if (u.includes("ipad") || (u.includes("android") && !u.includes("mobile"))) device = "تبلت";
  else if (u.includes("iphone")) device = "موبایل آیفون";
  else if (u.includes("ipod")) device = "موبایل آیفون";
  else if (u.includes("android")) device = "موبایل اندروید";
  else if (u.includes("windows")) device = "ویندوز";
  else if (u.includes("macintosh") || u.includes("mac os")) device = "مک";
  else if (u.includes("cros")) device = "کروم‌بوک";
  else if (u.includes("linux")) device = "لینوکس";
  let browser = "مرورگر ناشناس";
  if (u.includes("edg/")) browser = "Edge";
  else if (u.includes("samsungbrowser")) browser = "مرورگر سامسونگ";
  else if (u.includes("firefox")) browser = "فایرفاکس";
  else if (u.includes("opr/") || u.includes("opera")) browser = "اپرا";
  else if (u.includes("chrome")) browser = "کروم";
  else if (u.includes("safari")) browser = "سافاری";
  return `${device} — ${browser}`;
}

/** آی‌پی و مرورگر درخواست فعلی (پشت پروکسی هم درست کار می‌کند) */
export async function requestMeta(): Promise<{ ip: string | null; ua: string | null }> {
  try {
    const h = await headers();
    const xff = h.get("x-forwarded-for");
    const ip =
      (xff ? xff.split(",")[0] : h.get("x-real-ip") ?? "").trim() || null;
    const ua = h.get("user-agent");
    return { ip, ua };
  } catch {
    return { ip: null, ua: null };
  }
}
