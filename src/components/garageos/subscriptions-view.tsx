"use client";

// مدیریت اشتراک‌های تعمیرگاه‌ها: ثبت، ویرایش و تمدید + سابقه پرداخت‌ها

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Pencil,
  RefreshCcw,
  Loader2,
  History,
  Search,
  ShieldCheck,
  XCircle,
  FileSignature,
  Clock3,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  SubStatusBadge,
  JalaliText,
  Money,
  EmptyState,
  Field,
  JalaliInput,
  AmountInput,
  StatCard,
} from "@/components/garageos/shared";
import {
  createSubscription,
  updateSubscription,
  renewSubscription,
  approveSubscriptionRequest,
  rejectSubscriptionRequest,
} from "@/app/admin-actions";
import {
  toJalaliDisplay,
  addDaysIso,
  todayTehranIso,
  parseJalaliString,
  jalaliToIso,
  parseAmount,
  formatAmount,
} from "@/lib/jalali";
import { SUB_STATUS_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/labels";
import { planEndIso } from "@/lib/trial";
import type { AdminData, SubscriptionDTO, PlanDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

type PeriodForm = {
  planId: string;
  amount: string;
  startDate: string;
  endDate: string;
  status: string;
};

const SUB_STATUS_OPTIONS = [
  { value: "active", label: "فعال" },
  { value: "pending", label: "در انتظار تأیید" },
  { value: "expired", label: "منقضی‌شده" },
  { value: "cancelled", label: "لغوشده" },
  { value: "rejected", label: "ردشده" },
];

// ---------- منطق مشترک فرم‌ها ----------

function usePeriodForm(plans: PlanDTO[]) {
  const [form, setForm] = useState<PeriodForm>({
    planId: "",
    amount: "",
    startDate: "",
    endDate: "",
    status: "active",
  });

  function setPlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    setForm((f) => {
      const next = { ...f, planId };
      if (plan) {
        next.amount = String(plan.price);
        const parsed = parseJalaliString(f.startDate);
        if (parsed) {
          const iso = jalaliToIso(f.startDate)!;
          next.endDate = toJalaliDisplay(planEndIso(iso, plan.durationMonths));
        }
      }
      return next;
    });
  }

  function setStart(value: string) {
    setForm((f) => {
      const next = { ...f, startDate: value };
      const plan = plans.find((p) => p.id === f.planId);
      const parsed = parseJalaliString(value);
      if (plan && parsed) {
        const iso = jalaliToIso(value)!;
        next.endDate = toJalaliDisplay(planEndIso(iso, plan.durationMonths));
      }
      return next;
    });
  }

  return { form, setForm, setPlan, setStart };
}

function validatePeriod(form: PeriodForm): string | null {
  if (!parseJalaliString(form.startDate)) return "تاریخ شروع معتبر نیست (نمونه: 1404/08/01).";
  if (!parseJalaliString(form.endDate)) return "تاریخ پایان معتبر نیست (نمونه: 1404/08/01).";
  const s = jalaliToIso(form.startDate)!;
  const e = jalaliToIso(form.endDate)!;
  if (e <= s) return "تاریخ پایان باید بعد از تاریخ شروع باشد.";
  if (parseAmount(form.amount) === null) return "مبلغ معتبر نیست.";
  return null;
}

// ---------- نمای اصلی ----------

export function SubscriptionsView({ data }: { data: AdminData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SubscriptionDTO | null>(null);
  const [renewTarget, setRenewTarget] = useState<SubscriptionDTO | null>(null);

  // درخواست‌های اشتراک (تأیید قرارداد و واریزی)
  const [approveTarget, setApproveTarget] = useState<SubscriptionDTO | null>(null);
  const [approveStart, setApproveStart] = useState("");
  const [approveEnd, setApproveEnd] = useState("");
  const [approveBusy, setApproveBusy] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<SubscriptionDTO | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectBusy, setRejectBusy] = useState(false);

  const pendingRequests = useMemo(
    () => data.subscriptions.filter((s) => s.status === "pending"),
    [data.subscriptions]
  );

  function openApprove(s: SubscriptionDTO) {
    const today = todayTehranIso();
    setApproveStart(toJalaliDisplay(today));
    setApproveEnd(toJalaliDisplay(planEndIso(today, s.planDurationMonths)));
    setApproveTarget(s);
  }

  async function doApprove() {
    if (!approveTarget) return;
    setApproveBusy(true);
    const result = await approveSubscriptionRequest({
      id: approveTarget.id,
      startDate: approveStart,
      endDate: approveEnd,
    });
    setApproveBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setApproveTarget(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doReject() {
    if (!rejectTarget) return;
    setRejectBusy(true);
    const result = await rejectSubscriptionRequest({ id: rejectTarget.id, note: rejectNote });
    setRejectBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setRejectTarget(null);
      setRejectNote("");
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  const filtered = useMemo(() => {
    return data.subscriptions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim();
        return s.garageName.includes(q) || (s.planTitle ?? "").includes(q);
      }
      return true;
    });
  }, [data.subscriptions, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">اشتراک‌های تعمیرگاه‌ها</h1>
          <p className="mt-1 text-sm text-stone-500">
            ثبت، ویرایش و تمدید اشتراک — سابقه تمدیدها حفظ می‌شود
          </p>
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          ثبت اشتراک
        </Button>
      </div>

      {/* کارت‌های خلاصه */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="کل اشتراک‌ها" value={data.subscriptions.length.toLocaleString("fa-IR")} />
        <StatCard
          title="فعال"
          value={data.subscriptions.filter((s) => s.status === "active").length.toLocaleString("fa-IR")}
        />
        <StatCard
          title="منقضی‌شده"
          value={data.subscriptions.filter((s) => s.status === "expired").length.toLocaleString("fa-IR")}
        />
        <StatCard
          title="درآمد کل پرداخت‌ها"
          value={data.stats.totalRevenue.toLocaleString("fa-IR")}
          hint="تومان"
        />
      </div>

      {/* درخواست‌های در انتظار تأیید */}
      <PendingRequestsSection
        requests={pendingRequests}
        onApprove={openApprove}
        onReject={(s) => {
          setRejectNote("");
          setRejectTarget(s);
        }}
      />

      {/* فیلترها */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 shadow-sm">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            className="pr-9"
            placeholder="جست‌وجوی تعمیرگاه یا پلن..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="همه وضعیت‌ها" />
          </SelectTrigger>
          <SelectContent dir="rtl">
            <SelectItem value="all">همه وضعیت‌ها</SelectItem>
            {SUB_STATUS_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* جدول اشتراک‌ها */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>تعمیرگاه</TableHead>
                <TableHead>پلن</TableHead>
                <TableHead>مبلغ دوره</TableHead>
                <TableHead>بازه</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead>سابقه</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <EmptyState
                      title="اشتراکی یافت نشد"
                      description="با دکمه «ثبت اشتراک» اولین اشتراک را ایجاد کنید."
                    />
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-semibold text-stone-800">{s.garageName}</TableCell>
                  <TableCell>{s.planTitle ?? "—"}</TableCell>
                  <TableCell>
                    <Money value={s.amount} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <JalaliText value={s.start} /> تا <JalaliText value={s.end} />
                  </TableCell>
                  <TableCell>
                    <SubStatusBadge status={s.status} />
                  </TableCell>
                  <TableCell>
                    {s.renewedFromId ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">
                        <History className="h-3 w-3" />
                        تمدیدی
                      </span>
                    ) : (
                      <span className="text-xs text-stone-400">اصلی</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-600 text-red-700 hover:bg-red-50"
                        onClick={() => setRenewTarget(s)}
                      >
                        <RefreshCcw className="h-3.5 w-3.5" />
                        تمدید
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setEditTarget(s)}>
                        <Pencil className="h-3.5 w-3.5" />
                        ویرایش
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* سابقه پرداخت‌ها */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-bold text-stone-800">سابقه پرداخت‌ها</h2>
        </div>
        <div className="custom-scrollbar max-h-96 overflow-y-auto p-4">
          {data.payments.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">پرداختی ثبت نشده است.</p>
          ) : (
            <div className="space-y-2">
              {data.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-stone-800">{p.garageName}</p>
                    <p className="text-xs text-stone-500">
                      {p.note ?? "پرداخت اشتراک"} — {PAYMENT_METHOD_LABELS[p.method] ?? p.method} —{" "}
                      <JalaliText value={p.paidAt ?? p.createdAt} />
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        p.status === "paid"
                          ? "bg-red-100 text-red-700"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {PAYMENT_STATUS_LABELS[p.status] ?? p.status}
                    </span>
                    <Money value={p.amount} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* دیالوگ ثبت اشتراک */}
      <CreateSubscriptionDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        data={data}
        onDone={() => router.refresh()}
      />

      {/* دیالوگ ویرایش اشتراک */}
      {editTarget && (
        <EditSubscriptionDialog
          open={!!editTarget}
          onOpenChange={(v) => !v && setEditTarget(null)}
          target={editTarget}
          plans={data.plans}
          onDone={() => router.refresh()}
        />
      )}

      {/* دیالوگ تمدید اشتراک */}
      {renewTarget && (
        <RenewDialog
          open={!!renewTarget}
          onOpenChange={(v) => !v && setRenewTarget(null)}
          target={renewTarget}
          plans={data.plans}
          onDone={() => router.refresh()}
        />
      )}

      {/* دیالوگ تأیید درخواست اشتراک */}
      <Dialog open={!!approveTarget} onOpenChange={(v) => !v && setApproveTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>تأیید واریزی و صدور مجوز</DialogTitle>
            <DialogDescription>
              {approveTarget && approveTarget.amount <= 0 ? (
                <>
                  درخواست {approveTarget.garageName} برای پلن {approveTarget.planTitle ?? "—"}{" "}
                  (پلن رایگان — نیازی به واریز نیست) تأیید شود؟ با تأیید، اشتراک فعال و مجوز استفاده
                  صادر می‌شود.
                </>
              ) : (
                <>
                  واریزی {approveTarget?.garageName} برای پلن {approveTarget?.planTitle ?? "—"} به مبلغ{" "}
                  <Money value={approveTarget?.amount ?? 0} />
                  {approveTarget?.paymentRef ? ` (پیگیری: ${approveTarget.paymentRef})` : ""} دریافت شد؟
                  با تأیید، اشتراک فعال و مجوز استفاده صادر می‌شود.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="تاریخ شروع">
              <JalaliInput value={approveStart} onChange={setApproveStart} />
            </Field>
            <Field label="تاریخ پایان">
              <JalaliInput value={approveEnd} onChange={setApproveEnd} />
            </Field>
          </div>
          <p className="text-xs text-stone-500">
            تاریخ‌ها پیشنهادی بر اساس مدت پلن پر شده‌اند؛ می‌توانید تغییر دهید. اگر تعمیرگاه اشتراک
            فعالی داشته باشد، آن اشتراک منقضی و این یکی در زنجیره تمدید ثبت می‌شود.
          </p>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={doApprove}
              disabled={approveBusy}
            >
              {approveBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              تأیید و فعال‌سازی
            </Button>
            <Button variant="outline" onClick={() => setApproveTarget(null)} disabled={approveBusy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ رد درخواست */}
      <Dialog open={!!rejectTarget} onOpenChange={(v) => !v && setRejectTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>رد درخواست اشتراک</DialogTitle>
            <DialogDescription>
              درخواست {rejectTarget?.garageName} رد شود؟ دلیل رد برای تعمیرگاه نمایش داده می‌شود.
            </DialogDescription>
          </DialogHeader>
          <Field label="دلیل رد *">
            <Textarea
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="مثلاً واریزی یافت نشد — لطفاً مجدداً با شماره پیگیری صحیح ثبت کنید"
            />
          </Field>
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={doReject} disabled={rejectBusy}>
              {rejectBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
              رد درخواست
            </Button>
            <Button variant="outline" onClick={() => setRejectTarget(null)} disabled={rejectBusy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- بخش درخواست‌های در انتظار تأیید ----------

function PendingRequestsSection({
  requests,
  onApprove,
  onReject,
}: {
  requests: SubscriptionDTO[];
  onApprove: (s: SubscriptionDTO) => void;
  onReject: (s: SubscriptionDTO) => void;
}) {
  if (requests.length === 0) return null;
  return (
    <div className="rounded-xl border border-red-300 bg-red-50 shadow-sm">
      <div className="flex items-center gap-2 border-b border-red-200 px-5 py-4">
        <Clock3 className="h-5 w-5 text-red-600" />
        <h2 className="font-bold text-red-900">
          درخواست‌های اشتراک در انتظار تأیید
        </h2>
        <span className="rounded-full bg-red-200 px-2 py-0.5 text-xs font-bold text-red-900 tabular-nums">
          {requests.length.toLocaleString("fa-IR")}
        </span>
      </div>
      <div className="divide-y divide-red-100">
        {requests.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="text-sm">
              <p className="font-bold text-stone-800">
                {s.garageName} — پلن {s.planTitle ?? "—"}
              </p>
              <p className="mt-0.5 text-xs text-stone-600">
                مبلغ <Money value={s.amount} />
                {s.paymentRef && (
                  <>
                    {" "}
                    — شماره پیگیری واریز: <b className="tabular-nums">{s.paymentRef}</b>
                  </>
                )}
                {" "}
                — ثبت در <JalaliText value={s.createdAt} />
              </p>
              <p className="mt-1 flex items-center gap-1 text-xs text-red-700">
                <FileSignature className="h-3.5 w-3.5" />
                {s.contractAcceptedAt
                  ? `قرارداد امضا شده (پذیرش در ${toJalaliDisplay(s.contractAcceptedAt)})`
                  : "قرارداد امضا نشده (ثبت دستی مدیر)"}
              </p>
              {s.wantsDedicatedLink && (
                <p className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <Link2 className="h-3.5 w-3.5" />
                  تعمیرگاه «لینک اختصاصی» را هم درخواست کرده — از بخش تعمیرگاه‌ها اسلاگ را تنظیم کنید.
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                className="bg-red-600 hover:bg-red-700"
                onClick={() => onApprove(s)}
              >
                <ShieldCheck className="h-4 w-4" />
                تأیید و فعال‌سازی
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-red-200 text-red-600 hover:bg-red-50"
                onClick={() => onReject(s)}
              >
                <XCircle className="h-4 w-4" />
                رد
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- دیالوگ ثبت ----------

function CreateSubscriptionDialog({
  open,
  onOpenChange,
  data,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  data: AdminData;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [garageId, setGarageId] = useState("");
  const [busy, setBusy] = useState(false);
  const { form, setForm, setPlan, setStart } = usePeriodForm(data.plans);

  function openChanged(v: boolean) {
    if (v) {
      setGarageId("");
      setForm({
        planId: data.plans.find((p) => p.isActive)?.id ?? "",
        amount: data.plans.find((p) => p.isActive)?.price
          ? String(data.plans.find((p) => p.isActive)!.price)
          : "",
        startDate: toJalaliDisplay(todayTehranIso()),
        endDate: "",
        status: "active",
      });
      const first = data.plans.find((p) => p.isActive);
      if (first) {
        const iso = todayTehranIso();
        setForm({
          planId: first.id,
          amount: String(first.price),
          startDate: toJalaliDisplay(iso),
          endDate: toJalaliDisplay(planEndIso(iso, first.durationMonths)),
          status: "active",
        });
      }
    }
    onOpenChange(v);
  }

  async function submit() {
    if (!garageId) {
      toast({ title: "خطا", description: "تعمیرگاه را انتخاب کنید.", variant: "destructive" });
      return;
    }
    const err = validatePeriod(form);
    if (err) {
      toast({ title: "خطا", description: err, variant: "destructive" });
      return;
    }
    setBusy(true);
    const result = await createSubscription({
      garageId,
      planId: form.planId || null,
      amount: form.amount,
      startDate: form.startDate,
      endDate: form.endDate,
      status: form.status,
    });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      onOpenChange(false);
      onDone();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={openChanged}>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ثبت اشتراک جدید</DialogTitle>
          <DialogDescription>تعمیرگاه، پلن و بازه اشتراک را تعیین کنید.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="تعمیرگاه *">
            <Select value={garageId} onValueChange={setGarageId}>
              <SelectTrigger dir="rtl">
                <SelectValue placeholder="انتخاب تعمیرگاه" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                {data.garages.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="پلن" hint="با انتخاب پلن، مبلغ و تاریخ پایان خودکار پر می‌شود.">
            <Select value={form.planId} onValueChange={setPlan}>
              <SelectTrigger dir="rtl">
                <SelectValue placeholder="— بدون پلن —" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="none">— بدون پلن —</SelectItem>
                {data.plans.map((p) => (
                  <SelectItem key={p.id} value={p.id} disabled={!p.isActive}>
                    {p.title} — {p.durationMonths.toLocaleString("fa-IR")} ماه
                    {p.isActive ? "" : " (غیرفعال)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="مبلغ (تومان) *">
              <AmountInput value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
            </Field>
            <Field label="وضعیت *">
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  {SUB_STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="تاریخ شروع (شمسی) *">
              <JalaliInput value={form.startDate} onChange={setStart} />
            </Field>
            <Field label="تاریخ پایان (شمسی) *">
              <JalaliInput
                value={form.endDate}
                onChange={(v) => setForm({ ...form, endDate: v })}
              />
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            ثبت اشتراک
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- دیالوگ ویرایش ----------

function EditSubscriptionDialog({
  open,
  onOpenChange,
  target,
  plans,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  target: SubscriptionDTO;
  plans: PlanDTO[];
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<PeriodForm>({
    planId: target.planId ?? "none",
    amount: String(target.amount),
    startDate: toJalaliDisplay(target.start),
    endDate: toJalaliDisplay(target.end),
    status: target.status,
  });

  function handlePlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    setForm((f) => {
      const next = { ...f, planId };
      if (plan) {
        next.amount = String(plan.price);
        const parsed = parseJalaliString(f.startDate);
        if (parsed) {
          next.endDate = toJalaliDisplay(
            planEndIso(jalaliToIso(f.startDate)!, plan.durationMonths)
          );
        }
      }
      return next;
    });
  }

  async function submit() {
    const err = validatePeriod(form);
    if (err) {
      toast({ title: "خطا", description: err, variant: "destructive" });
      return;
    }
    setBusy(true);
    const result = await updateSubscription({
      id: target.id,
      planId: form.planId === "none" ? null : form.planId,
      amount: form.amount,
      startDate: form.startDate,
      endDate: form.endDate,
      status: form.status,
    });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      onOpenChange(false);
      onDone();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ویرایش اشتراک — {target.garageName}</DialogTitle>
          <DialogDescription>
            بازه فعلی: <JalaliText value={target.start} /> تا <JalaliText value={target.end} />
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="پلن">
            <Select value={form.planId} onValueChange={handlePlan}>
              <SelectTrigger dir="rtl">
                <SelectValue placeholder="— بدون پلن —" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="none">— بدون پلن —</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.title} — {p.durationMonths.toLocaleString("fa-IR")} ماه
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="مبلغ (تومان) *">
              <AmountInput value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
            </Field>
            <Field label="وضعیت *">
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  {SUB_STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="تاریخ شروع (شمسی) *">
              <JalaliInput
                value={form.startDate}
                onChange={(v) => {
                  setForm((f) => ({ ...f, startDate: v }));
                }}
              />
            </Field>
            <Field label="تاریخ پایان (شمسی) *">
              <JalaliInput
                value={form.endDate}
                onChange={(v) => setForm({ ...form, endDate: v })}
              />
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            ذخیره تغییرات
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- دیالوگ تمدید ----------

function RenewDialog({
  open,
  onOpenChange,
  target,
  plans,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  target: SubscriptionDTO;
  plans: PlanDTO[];
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<PeriodForm>(() => {
    const defaultPlan =
      plans.find((p) => p.id === target.planId) ?? plans.find((p) => p.isActive) ?? plans[0] ?? null;
    const wasActive = target.status === "active";
    const startIso = wasActive ? addDaysIso(target.end, 1) : todayTehranIso();
    return {
      planId: defaultPlan?.id ?? "none",
      amount: String(defaultPlan?.price ?? target.amount),
      startDate: toJalaliDisplay(startIso),
      endDate: defaultPlan ? toJalaliDisplay(planEndIso(startIso, defaultPlan.durationMonths)) : "",
      status: "active",
    };
  });

  const wasActive = target.status === "active";

  function handlePlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    setForm((f) => {
      const next = { ...f, planId };
      if (plan) {
        next.amount = String(plan.price);
        const parsed = parseJalaliString(f.startDate);
        if (parsed) {
          next.endDate = toJalaliDisplay(
            planEndIso(jalaliToIso(f.startDate)!, plan.durationMonths)
          );
        }
      }
      return next;
    });
  }

  function handleStart(value: string) {
    setForm((f) => {
      const next = { ...f, startDate: value };
      const plan = plans.find((p) => p.id === f.planId);
      const parsed = parseJalaliString(value);
      if (plan && parsed) {
        next.endDate = toJalaliDisplay(planEndIso(jalaliToIso(value)!, plan.durationMonths));
      }
      return next;
    });
  }

  async function submit() {
    const err = validatePeriod(form);
    if (err) {
      toast({ title: "خطا", description: err, variant: "destructive" });
      return;
    }
    setBusy(true);
    const result = await renewSubscription({
      subscriptionId: target.id,
      planId: form.planId === "none" ? null : form.planId,
      amount: form.amount,
      startDate: form.startDate,
      endDate: form.endDate,
      status: form.status,
    });
    setBusy(false);
    if (result.ok) {
      toast({ title: "تمدید انجام شد", description: result.message });
      onOpenChange(false);
      onDone();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCcw className="h-5 w-5 text-red-600" />
            تمدید اشتراک — {target.garageName}
          </DialogTitle>
          <DialogDescription>
            برای دوره جدید یک رکورد اشتراک جدید ثبت می‌شود و سابقه تمدیدها حفظ می‌گردد.
            {wasActive && " اشتراک قبلی پس از ثبت، به‌صورت خودکار منقضی می‌شود."}
          </DialogDescription>
        </DialogHeader>

        {/* اطلاعات اشتراک فعلی */}
        <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
          <p>
            <span className="font-medium">بازه فعلی: </span>
            <JalaliText value={target.start} /> تا <JalaliText value={target.end} />
          </p>
          <p className="mt-1">
            <span className="font-medium">پلن فعلی: </span>
            {target.planTitle ?? "—"} — وضعیت فعلی: <SubStatusBadge status={target.status} />
          </p>
        </div>

        <div className="space-y-4">
          <Field label="پلن تمدید">
            <Select value={form.planId} onValueChange={handlePlan}>
              <SelectTrigger dir="rtl">
                <SelectValue placeholder="— بدون پلن —" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="none">— بدون پلن —</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id} disabled={!p.isActive}>
                    {p.title} — {p.durationMonths.toLocaleString("fa-IR")} ماه
                    {p.isActive ? "" : " (غیرفعال)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="مبلغ (تومان) *">
              <AmountInput value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
            </Field>
            <Field label="وضعیت اشتراک جدید *">
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  {SUB_STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="تاریخ شروع (شمسی) *"
              hint={wasActive ? "پیشنهادی: روز بعد از پایان دوره فعلی" : undefined}
            >
              <JalaliInput value={form.startDate} onChange={handleStart} />
            </Field>
            <Field label="تاریخ پایان (شمسی) *" hint="خودکار محاسبه می‌شود؛ قابل ویرایش است.">
              <JalaliInput
                value={form.endDate}
                onChange={(v) => setForm({ ...form, endDate: v })}
              />
            </Field>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
            ثبت تمدید
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
