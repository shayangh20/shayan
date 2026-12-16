// ارسال کد یکبار مصرف با پیامک یا تماس تلفنی
// سرویس پشتیبانی‌شده: کاوه‌نگار (kavenegar.com) — محبوب‌ترین سرویس پیامک ایران
// اگر کلید API تنظیم نشده باشد «حالت آزمایشی» فعال است: پیامکی ارسال نمی‌شود
// و کد به‌جای ارسال، در رابط کاربری ورود نمایش داده می‌شود.

import { db } from "@/lib/db";

export type SmsChannel = "sms" | "voice";

export type SmsConfig = { apiKey: string | null; sender: string | null };

export async function getSmsConfig(): Promise<SmsConfig> {
  try {
    const rows = await db.setting.findMany({
      where: { key: { in: ["sms_api_key", "sms_sender"] } },
    });
    const map = new Map(rows.map((r) => [r.key, r.value.trim()]));
    const apiKey = map.get("sms_api_key") || null;
    const sender = map.get("sms_sender") || null;
    return { apiKey: apiKey || null, sender: sender || null };
  } catch {
    return { apiKey: null, sender: null };
  }
}

/** متن پیامک */
function smsText(code: string): string {
  return `کد ورود شما به MyGarage: ${code}
این کد ۳ دقیقه اعتبار دارد.`;
}

/** متن تماس صوتی — رقم‌ها با فاصله تا TTS آن‌ها را تک‌تک بخواند */
function voiceText(code: string): string {
  const spaced = code.split("").join(" ");
  return `کد ورود شما ${spaced} است. MyGarage`;
}

type KavenegarResponse = {
  return?: { status?: number; message?: string };
};

async function kavenegarRequest(
  path: string,
  apiKey: string,
  params: URLSearchParams
): Promise<{ ok: boolean; error?: string }> {
  const url = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/${path}?${params.toString()}`;
  try {
    const res = await fetch(url, { method: "GET", cache: "no-store" });
    let json: KavenegarResponse = {};
    try {
      json = (await res.json()) as KavenegarResponse;
    } catch {
      // پاسخ JSON نبود — ادامه با وضعیت HTTP
    }
    if (res.ok && json?.return?.status === 200) return { ok: true };
    const apiMsg = json?.return?.message;
    let error = apiMsg ? `سرویس پیامک: ${apiMsg}` : `سرویس پیامک پاسخ نداد (کد ${res.status}).`;
    // کلید اشتباه یا حساب غیرفعال
    if (res.status === 401 || res.status === 403) {
      error = "کلید API سرویس پیامک معتبر نیست.";
    } else if (res.status === 402) {
      error = "اعتبار حساب سرویس پیامک کافی نیست.";
    }
    return { ok: false, error };
  } catch {
    return {
      ok: false,
      error: "اتصال به سرویس پیامک برقرار نشد (اینترنت سرور را بررسی کنید).",
    };
  }
}

/**
 * ارسال کد ورود به شماره موبایل.
 * - پیامک: sms/send.json
 * - تماس تلفنی: call/maketts.json (و در صورت نبود متد، voice/send.json قدیمی)
 * خروجی demo=true یعنی کلید API تنظیم نشده و کد باید در UI نمایش داده شود.
 */
export async function sendOtpCode(
  phone: string,
  code: string,
  channel: SmsChannel
): Promise<{ sent: boolean; demo: boolean; error?: string }> {
  const { apiKey, sender } = await getSmsConfig();
  if (!apiKey) return { sent: true, demo: true };

  if (channel === "sms") {
    const params = new URLSearchParams({ receptor: phone, message: smsText(code) });
    if (sender) params.set("sender", sender);
    return kavenegarRequest("sms/send.json", apiKey, params).then((r) => ({
      sent: r.ok,
      demo: false,
      error: r.error,
    }));
  }

  // تماس تلفنی (خواندن خودکار متن)
  const voiceParams = new URLSearchParams({ receptor: phone, message: voiceText(code) });
  const primary = await kavenegarRequest("call/maketts.json", apiKey, voiceParams);
  if (primary.ok) return { sent: true, demo: false };
  // حساب‌های قدیمی متد voice/send را دارند
  if (primary.error && /متد تعریف نشده|کد 404|کد 405/.test(primary.error)) {
    const legacy = await kavenegarRequest("voice/send.json", apiKey, voiceParams);
    return { sent: legacy.ok, demo: false, error: legacy.error };
  }
  return { sent: false, demo: false, error: primary.error };
}
