"use client";

// ورود پرسنل از صفحه اختصاصی تعمیرگاه (/g/<slug>)
// بازوی تاشو پایین صفحه: مدیر تعمیرگاه با نام کاربری یا شماره موبایل وارد می‌شود
// و به پنل مدیریت همان تعمیرگاه می‌رود. برای بازدیدکننده عادی جمع است.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Wrench, ChevronDown, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { loginAction } from "@/app/actions";

export default function GarageStaffLogin() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  async function submit() {
    setError(null);
    setBusy(true);
    const result = await loginAction(username, password);
    setBusy(false);
    if (result.ok) {
      setSuccess(true);
      setTimeout(() => window.location.assign("/"), 700);
    } else {
      setError(result.message ?? "ورود ناموفق بود.");
    }
  }

  if (!open) {
    return (
      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white/80 px-4 py-2 text-xs font-medium text-stone-500 backdrop-blur transition hover:border-red-300 hover:text-red-700"
        >
          <Wrench className="h-3.5 w-3.5" />
          ورود پرسنل این تعمیرگاه
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-6 w-full max-w-sm rounded-2xl border border-white/50 bg-white/85 p-4 shadow-lg backdrop-blur-xl">
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-800">
        <Wrench className="h-4 w-4 text-red-600" />
        ورود پرسنل این تعمیرگاه
      </h3>

      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="staff-username-g" className="text-xs font-medium text-stone-600">
            نام کاربری یا شماره موبایل
          </Label>
          <Input
            id="staff-username-g"
            dir="ltr"
            className="text-left"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin یا 09121234567"
            autoComplete="username"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="staff-password-g" className="text-xs font-medium text-stone-600">
            رمز عبور
          </Label>
          <Input
            id="staff-password-g"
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
          <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <Button type="submit" className="w-full bg-red-600 hover:bg-red-700" disabled={busy || success}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : success ? (
            <>
              <Check className="h-4 w-4" />
              ورود موفق
            </>
          ) : (
            "ورود به پنل مدیریت"
          )}
        </Button>
      </form>
    </div>
  );
}
