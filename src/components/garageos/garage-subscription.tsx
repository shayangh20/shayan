"use client";

// بخش اشتراک سمت تعمیرگاه — مشاهده وضعیت، خرید پلن با پذیرش قرارداد و ثبت واریزی

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  Loader2,
  CheckCircle2,
  Clock3,
  ShieldAlert,
  FileSignature,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SubStatusBadge, JalaliText, Money, EmptyState } from "@/components/garageos/shared";
import { requestSubscription } from "@/app/actions";
import { TRIAL_PLAN_TITLE } from "@/lib/trial";
import { SUBSCRIPTION_CONTRACT, CONTRACT_TITLE } from "@/lib/contract";
import { formatToman } from "@/lib/jalali";
import type { GarageData, PlanDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

export function GarageSubscriptionView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [selectedPlan, setSelectedPlan] = useState<PlanDTO | null>(null);
  const [open, setOpen] = useState(false);

  const sub = data.subscription;
  const pending = data.subRequests.find((r) => r.status === "pending");
  const rejected = data.subRequests.filter((r) => r.status === "rejected");

  function openPurchase(plan: PlanDTO) {
    setSelectedPlan(plan);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* وضعیت اشتراک فعلی */}
      <div className="rounded-xl border border-red-200 bg-gradient-to-l from-red-50 to-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600 text-white">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold text-stone-800">اشتراک فعلی</p>
              {sub ? (
                <p className="mt-0.5 text-sm text-stone-600">
                  پلن {sub.planTitle ?? "—"} — از <JalaliText value={sub.start} /> تا{" "}
                  <JalaliText value={sub.end} />
                  {data.access.daysLeft !== null && (
                    <span className="tabular-nums">
                      {" "}
                      ({data.access.daysLeft.toLocaleString("fa-IR")} روز مانده)
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-0.5 text-sm text-stone-500">اشتراک فعالی ندارید.</p>
              )}
            </div>
          </div>
          {sub && <SubStatusBadge status={sub.status} />}
        </div>
      </div>

      {/* درخواست در انتظار تأیید */}
      {pending && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <div className="flex items-start gap-3">
            <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="text-sm">
              <p className="font-bold text-red-900">درخواست شما در انتظار تأیید مدیر است</p>
              <p className="mt-1 text-red-800">
                پلن <b>{pending.planTitle ?? "—"}</b> به مبلغ <Money value={pending.amount} />
                {pending.paymentRef && (
                  <>
                    {" "}
                    — شماره پیگیری واریز: <b className="tabular-nums">{pending.paymentRef}</b>
                  </>
              )}
                {" "}— ثبت‌شده در <JalaliText value={pending.createdAt} />
              </p>
              <p className="mt-1 text-xs text-red-700">
                پس از بررسی واریزی توسط مدیر سیستم، دسترسی شما فعال می‌شود.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* درخواست‌های ردشده */}
      {rejected.map((r) => (
        <div key={r.id} className="rounded-xl border border-red-200 bg-red-50 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="text-sm">
              <p className="font-bold text-red-900">درخواست شما رد شد</p>
              <p className="mt-1 text-red-800">
                پلن <b>{r.planTitle ?? "—"}</b> به مبلغ <Money value={r.amount} /> — ثبت‌شده در{" "}
                <JalaliText value={r.createdAt} />
              </p>
              {r.adminNote && (
                <p className="mt-1 text-xs text-red-700">
                  دلیل مدیر: <b>{r.adminNote}</b>
                </p>
              )}
              <p className="mt-1 text-xs text-red-700">می‌توانید مجدداً درخواست جدید ثبت کنید.</p>
            </div>
          </div>
        </div>
      ))}

      {/* پلن‌ها */}
      <div>
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-red-700" />
          <h2 className="text-lg font-bold text-stone-800">پلن‌های اشتراک</h2>
        </div>
        {data.plans.length === 0 ? (
          <EmptyState title="پلنی برای فروش فعال نیست" description="با مدیر سیستم تماس بگیرید." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.plans.map((plan) => {
              const isFree = plan.price <= 0;
              const isTrial = isFree || plan.title === TRIAL_PLAN_TITLE;
              return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-xl border bg-card p-5 shadow-sm transition hover:shadow-md ${
                  isTrial ? "border-red-300 hover:border-red-400" : "border-stone-200 hover:border-red-300"
                }`}
              >
                {isTrial && (
                  <span className="absolute -top-2.5 right-4 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                    تستی رایگان
                  </span>
                )}
                <p className="text-base font-extrabold text-stone-800">{plan.title}</p>
                <p className="mt-1 text-xs text-stone-500">
                  {plan.durationMonths > 0
                    ? `${plan.durationMonths.toLocaleString("fa-IR")} ماهه`
                    : "هفتگی — ۷ روز"}
                </p>
                {isFree ? (
                  <p className="mt-3 text-xl font-black tabular-nums text-red-600">رایگان</p>
                ) : plan.discountPercent > 0 ? (
                  <div className="mt-3">
                    <p className="text-xl font-black tabular-nums text-red-700">
                      {formatToman(Math.round((plan.price * (100 - plan.discountPercent)) / 100))}
                      <span className="ms-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        {plan.discountPercent.toLocaleString("fa-IR")}٪ تخفیف
                      </span>
                    </p>
                    <p className="mt-0.5 text-sm tabular-nums text-stone-400 line-through">
                      {formatToman(plan.price)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-xl font-black tabular-nums text-red-700">
                    {formatToman(plan.price)}
                  </p>
                )}
                {plan.durationMonths > 0 && (
                  <p className="mt-1 text-[11px] text-stone-400">
                    ماهانه ≈{" "}
                    {formatToman(
                      Math.round(
                        (plan.price * (100 - Math.min(Math.max(plan.discountPercent, 0), 90))) /
                          100 /
                          plan.durationMonths
                      )
                    )}
                  </p>
                )}
                <Button
                  className={`mt-4 w-full ${isTrial ? "bg-red-500 hover:bg-red-600" : "bg-red-600 hover:bg-red-700"}`}
                  onClick={() => openPurchase(plan)}
                  disabled={!!pending}
                >
                  {isTrial ? "شروع دوره تستی" : "تهیه و درخواست"}
                </Button>
              </div>
              );
            })}
          </div>
        )}
        {pending && (
          <p className="mt-3 text-xs text-stone-500">
            تا بررسی شدن درخواست فعلی، ثبت درخواست جدید امکان‌پذیر نیست.
          </p>
        )}
      </div>

      {/* سابقه اشتراک‌ها و درخواست‌ها */}
      {(sub || data.subRequests.length > 0) && (
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="border-b px-5 py-4">
            <h2 className="font-bold text-stone-800">سابقه اشتراک‌ها</h2>
          </div>
          <div className="divide-y">
            {[...(sub ? [sub] : []), ...data.subRequests].map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <div>
                  <p className="font-medium text-stone-800">
                    پلن {s.planTitle ?? "—"} — <Money value={s.amount} />
                  </p>
                  <p className="text-xs text-stone-500">
                    از <JalaliText value={s.start} /> تا <JalaliText value={s.end} />
                    {s.paymentRef ? ` — پیگیری: ${s.paymentRef}` : ""}
                  </p>
                  {s.status === "rejected" && s.adminNote && (
                    <p className="text-xs text-red-600">دلیل رد: {s.adminNote}</p>
                  )}
                </div>
                <SubStatusBadge status={s.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* دیالوگ خرید پلن + قرارداد */}
      <PurchaseDialog
        open={open}
        onOpenChange={setOpen}
        plan={selectedPlan}
        paymentInfo={data.paymentInfo}
        onDone={() => {
          setOpen(false);
          toast({
            title: "انجام شد",
            description: "درخواست شما ثبت شد و در انتظار تأیید مدیر است.",
          });
          router.refresh();
        }}
      />
    </div>
  );
}

// ---------- دیالوگ خرید ----------

function PurchaseDialog({
  open,
  onOpenChange,
  plan,
  paymentInfo,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plan: PlanDTO | null;
  paymentInfo: string | null;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [paymentRef, setPaymentRef] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [wantsLink, setWantsLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const isFree = (plan?.price ?? 1) <= 0;
  const finalPrice = plan
    ? Math.round((plan.price * (100 - Math.min(Math.max(plan.discountPercent, 0), 90))) / 100)
    : 0;

  async function submit() {
    if (!plan) return;
    if (!accepted) {
      toast({
        title: "خطا",
        description: "برای ثبت درخواست باید قرارداد را بپذیرید.",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    const result = await requestSubscription({
      planId: plan.id,
      paymentRef: paymentRef || "",
      wantsLink,
    });
    setBusy(false);
    if (result.ok) {
      setPaymentRef("");
      setAccepted(false);
      setWantsLink(false);
      onDone();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>تهیه پلن {plan?.title ?? ""}</DialogTitle>
          <DialogDescription>
            {isFree
              ? "این پلن رایگان است؛ نیازی به واریز نیست. فقط قرارداد را بپذیرید تا درخواست برای تأیید مدیر ارسال شود."
              : "مبلغ را واریز کنید، شماره پیگیری را وارد و قرارداد را بپذیرید. مدیر سیستم پس از بررسی، اشتراک شما را فعال می‌کند."}
          </DialogDescription>
        </DialogHeader>

        {plan && (
          <div className="space-y-4">
            {/* خلاصه پلن */}
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3">
              <span className="text-sm text-red-900">
                پلن {plan.title} —{" "}
                {plan.durationMonths > 0
                  ? `${plan.durationMonths.toLocaleString("fa-IR")} ماهه`
                  : "هفتگی — ۷ روز"}
              </span>
              <span className="text-left">
                {isFree ? (
                  <span className="block text-base font-black tabular-nums text-red-700">رایگان</span>
                ) : plan.discountPercent > 0 ? (
                  <>
                    <span className="block text-base font-black tabular-nums text-red-700">
                      {formatToman(finalPrice)}
                    </span>
                    <span className="block text-xs tabular-nums text-stone-400 line-through">
                      {formatToman(plan.price)} — {plan.discountPercent.toLocaleString("fa-IR")}٪ تخفیف
                    </span>
                  </>
                ) : (
                  <span className="block text-base font-black tabular-nums text-red-700">
                    {formatToman(plan.price)}
                  </span>
                )}
              </span>
            </div>

            {/* انتخاب لینک اختصاصی */}
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-emerald-600"
                checked={wantsLink}
                onChange={(e) => setWantsLink(e.target.checked)}
              />
              <span className="flex-1 text-stone-700">
                <span className="font-semibold">لینک اختصاصی تعمیرگاه را هم می‌خواهم</span>
                <span className="mt-1 block text-xs text-stone-500">
                  صفحهٔ عمومی اختصاصی با آدرس اختصاصی در سایت (مثل garash.ir/نام‌تعمیرگاه) که می‌توانید
                  روی پوستر، کارت ویزیت و استوری‌ها بگذارید. بعد از تأیید مدیر، فعال می‌شود.
                </span>
              </span>
            </label>

            {isFree ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                این یک <b>دوره تستی رایگان ۷ روزه</b> است. پس از پذیرش قرارداد، درخواست شما برای
                فعال‌سازی به مدیر سیستم ارسال می‌شود.
              </div>
            ) : (
              <>
            {/* اطلاعات پرداخت مدیر */}
            <div className="rounded-lg border bg-stone-50 p-4 text-sm">
              <p className="mb-1 flex items-center gap-1.5 font-bold text-stone-700">
                <CreditCard className="h-4 w-4 text-red-700" />
                اطلاعات واریز
              </p>
              {paymentInfo ? (
                <p className="whitespace-pre-wrap leading-6 text-stone-600">{paymentInfo}</p>
              ) : (
                <p className="text-stone-500">
                  اطلاعات حساب برای واریز از مدیر سیستم بگیرید (مدیر می‌تواند از بخش «پلن‌های
                  اشتراک» این متن را تنظیم کند).
                </p>
              )}
            </div>

            {/* شماره پیگیری */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">
                شماره پیگیری / کد واریز *
              </label>
              <Input
                dir="ltr"
                className="text-left tabular-nums"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="مثلاً 845123"
              />
            </div>
              </>
            )}

            {/* قرارداد */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-bold text-stone-700">
                <FileSignature className="h-4 w-4 text-red-700" />
                {CONTRACT_TITLE}
              </p>
              <div className="custom-scrollbar max-h-56 overflow-y-auto rounded-lg border bg-stone-50 p-4 text-xs leading-6 text-stone-600">
                <p className="whitespace-pre-wrap">{SUBSCRIPTION_CONTRACT}</p>
              </div>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-stone-700">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-red-600"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <span>
                  متن قرارداد را مطالعه کردم و <b>پذیرش کامل</b> آن را اعلام می‌کنم. ثبت این
                  درخواست به‌منزله امضای الکترونیکی قرارداد است.
                </span>
              </label>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            className={isFree ? "bg-red-500 hover:bg-red-600" : "bg-red-600 hover:bg-red-700"}
            onClick={submit}
            disabled={busy || !plan}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {isFree ? "ثبت درخواست دوره تستی" : "ثبت درخواست و واریزی"}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
