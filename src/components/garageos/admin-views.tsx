"use client";

// نماهای پنل مدیریت کل: داشبورد، تعمیرگاه‌ها، پلن‌های اشتراک

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  ReceiptText,
  Banknote,
  CalendarClock,
  Plus,
  Pencil,
  Loader2,
  AlertTriangle,
  Ban,
  CheckCircle2,
  CreditCard,
  MessageSquare,
  Link2,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
  StatCard,
  SubStatusBadge,
  JalaliText,
  Money,
  EmptyState,
  Field,
  AmountInput,
} from "@/components/garageos/shared";
import { createGarage, updateGarage, setGarageAccess, updatePaymentSetting, updateSmsSettings, setGarageSlug, setGarageDirectoryVisible, updatePlatformSupportSettings, sendAdminTicketReply, deletePortalAccountAdmin, resetPortalPasswordAdmin } from "@/app/admin-actions";
import { createPlan, updatePlan } from "@/app/admin-actions";
import { TRIAL_PLAN_TITLE } from "@/lib/trial";
import { toJalaliDisplay } from "@/lib/jalali";
import type { AdminData, GarageDTO, PlanDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

// ---------- داشبورد مدیر کل ----------

export function AdminDashboard({ data }: { data: AdminData }) {
  const expiringSoon = useMemo(() => {
    return data.garages
      .filter(
        (g) =>
          g.activeSubscription &&
          g.activeSubscription.daysLeft !== null &&
          g.activeSubscription.daysLeft <= 30
      )
      .sort(
        (a, b) => (a.activeSubscription?.daysLeft ?? 999) - (b.activeSubscription?.daysLeft ?? 999)
      );
  }, [data.garages]);

  const recentPayments = data.payments.filter((p) => p.status === "paid").slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-800">داشبورد مدیریت کل</h1>
        <p className="mt-1 text-sm text-stone-500">
          وضعیت کلی تعمیرگاه‌ها، اشتراک‌ها و درآمد سامانه
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="تعمیرگاه‌های ثبت‌شده"
          value={data.stats.garagesCount.toLocaleString("fa-IR")}
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          title="اشتراک‌های فعال"
          value={data.stats.activeSubscriptions.toLocaleString("fa-IR")}
          icon={<ReceiptText className="h-5 w-5" />}
        />
        <StatCard
          title="درآمد این ماه"
          value={`${data.stats.monthRevenue.toLocaleString("fa-IR")}`}
          hint="تومان"
          icon={<Banknote className="h-5 w-5" />}
        />
        <StatCard
          title="درآمد کل"
          value={`${data.stats.totalRevenue.toLocaleString("fa-IR")}`}
          hint="تومان"
          icon={<Banknote className="h-5 w-5" />}
        />
      </div>

      {/* اشتراک‌های در شرف انقضا */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b px-5 py-4">
          <AlertTriangle className="h-4 w-4 text-red-500" />
          <h2 className="font-bold text-stone-800">اشتراک‌های در شرف انقضا (۳۰ روز آینده)</h2>
        </div>
        <div className="p-4">
          {expiringSoon.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">موردی یافت نشد.</p>
          ) : (
            <div className="space-y-2">
              {expiringSoon.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50 px-4 py-3"
                >
                  <div>
                    <p className="font-semibold text-stone-800">{g.name}</p>
                    <p className="text-xs text-stone-500">
                      پلن {g.activeSubscription?.planTitle ?? "—"} — پایان{" "}
                      <JalaliText value={g.activeSubscription?.end} />
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                      (g.activeSubscription?.daysLeft ?? 0) <= 7
                        ? "bg-red-100 text-red-700"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {(g.activeSubscription?.daysLeft ?? 0).toLocaleString("fa-IR")} روز مانده
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* آخرین پرداخت‌ها */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-bold text-stone-800">آخرین پرداخت‌ها</h2>
        </div>
        <div className="p-4">
          {recentPayments.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">پرداختی ثبت نشده است.</p>
          ) : (
            <div className="space-y-2">
              {recentPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50 px-4 py-3"
                >
                  <div>
                    <p className="font-semibold text-stone-800">{p.garageName}</p>
                    <p className="text-xs text-stone-500">
                      {p.note ?? "پرداخت اشتراک"} — <JalaliText value={p.paidAt ?? p.createdAt} />
                    </p>
                  </div>
                  <Money value={p.amount} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- تعمیرگاه‌ها ----------

const emptyGarage = { name: "", ownerName: "", phone: "", address: "" };

export function GaragesView({ data }: { data: AdminData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<GarageDTO | null>(null);
  const [form, setForm] = useState({ ...emptyGarage });
  const [busy, setBusy] = useState(false);

  // قطع/وصل دسترسی
  const [blockTarget, setBlockTarget] = useState<GarageDTO | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [blockBusy, setBlockBusy] = useState(false);

  // لینک اختصاصی (صفحه عمومی /g/<slug>)
  const [linkTarget, setLinkTarget] = useState<GarageDTO | null>(null);
  const [linkSlug, setLinkSlug] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);

  function openLinkDialog(g: GarageDTO) {
    setLinkSlug(g.slug ?? "");
    setLinkTarget(g);
  }

  async function saveSlug() {
    if (!linkTarget) return;
    setLinkBusy(true);
    const result = await setGarageSlug({ id: linkTarget.id, slug: linkSlug });
    setLinkBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      // به‌روزرسانی زنده دیالوگ تا کادر «آدرس فعلی» درست شود
      const raw = linkSlug.trim().toLowerCase();
      setLinkTarget({ ...linkTarget, slug: raw || null });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function toggleDirectory(g: GarageDTO, visible: boolean) {
    const result = await setGarageDirectoryVisible({ id: g.id, visible });
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setLinkTarget({ ...g, showInDirectory: visible });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  function openBlock(g: GarageDTO) {
    setBlockReason("");
    setBlockTarget(g);
  }

  async function doBlock() {
    if (!blockTarget) return;
    setBlockBusy(true);
    const result = await setGarageAccess({ id: blockTarget.id, blocked: true, reason: blockReason });
    setBlockBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setBlockTarget(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doUnblock(g: GarageDTO) {
    setBlockBusy(true);
    const result = await setGarageAccess({ id: g.id, blocked: false });
    setBlockBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyGarage });
    setDialogOpen(true);
  }

  function openEdit(g: GarageDTO) {
    setEditing(g);
    setForm({
      name: g.name,
      ownerName: g.ownerName ?? "",
      phone: g.phone ?? "",
      address: g.address ?? "",
    });
    setDialogOpen(true);
  }

  async function submit() {
    if (!form.name.trim()) {
      toast({ title: "خطا", description: "نام تعمیرگاه را وارد کنید.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const result = editing
      ? await updateGarage({ id: editing.id, ...form })
      : await createGarage({ ...form });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDialogOpen(false);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">مدیریت تعمیرگاه‌ها</h1>
          <p className="mt-1 text-sm text-stone-500">
            ایجاد و ویرایش تعمیرگاه‌های مشترک سامانه
          </p>
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          تعمیرگاه جدید
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>نام تعمیرگاه</TableHead>
                <TableHead>مدیر / مالک</TableHead>
                <TableHead>تلفن</TableHead>
                <TableHead>اشتراک فعلی</TableHead>
                <TableHead>تاریخ ثبت</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.garages.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState title="هنوز تعمیرگاهی ثبت نشده است" />
                  </TableCell>
                </TableRow>
              )}
              {data.garages.map((g) => (
                <TableRow key={g.id}>
                  <TableCell>
                    <p className="flex items-center gap-2 font-semibold text-stone-800">
                      {g.name}
                      {g.accessBlocked && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                          مسدود
                        </span>
                      )}
                    </p>
                    {g.accessBlocked && g.blockReason && (
                      <p className="mt-0.5 text-[11px] text-red-500">دلیل: {g.blockReason}</p>
                    )}
                    {g.address && <p className="text-xs text-stone-400">{g.address}</p>}
                    {g.slug && (
                      <p dir="ltr" className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <Link2 className="h-3 w-3" />
                        /g/{g.slug}
                      </p>
                    )}
                    {!g.showInDirectory && (
                      <span className="mt-1 inline-block rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                        مخفی از لیست عمومی
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{g.ownerName ?? "—"}</TableCell>
                  <TableCell dir="ltr" className="text-right tabular-nums">
                    {g.phone ?? "—"}
                  </TableCell>
                  <TableCell>
                    {g.activeSubscription ? (
                      <div className="space-y-1">
                        <SubStatusBadge status={g.activeSubscription.status} />
                        <p className="text-xs text-stone-500">
                          تا <JalaliText value={g.activeSubscription.end} />
                          {g.activeSubscription.daysLeft !== null && (
                            <span className="tabular-nums">
                              {" "}
                              ({g.activeSubscription.daysLeft.toLocaleString("fa-IR")} روز)
                            </span>
                          )}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-stone-400">بدون اشتراک</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <JalaliText value={g.createdAt} />
                  </TableCell>
                  <TableCell className="text-left">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => openLinkDialog(g)}>
                        <Link2 className="h-3.5 w-3.5" />
                        لینک
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openEdit(g)}>
                        <Pencil className="h-3.5 w-3.5" />
                        ویرایش
                      </Button>
                      {g.accessBlocked ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-red-200 text-red-700 hover:bg-red-50"
                          disabled={blockBusy}
                          onClick={() => doUnblock(g)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          رفع مسدودی
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-red-200 text-red-600 hover:bg-red-50"
                          onClick={() => openBlock(g)}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          قطع دسترسی
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* دیالوگ ایجاد/ویرایش */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "ویرایش تعمیرگاه" : "تعمیرگاه جدید"}</DialogTitle>
            <DialogDescription>
              اطلاعات پایه تعمیرگاه را وارد کنید.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="نام تعمیرگاه *">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثلاً تعمیرگاه تخصصی رنو پارس"
              />
            </Field>
            <Field label="مدیر / مالک">
              <Input
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              />
            </Field>
            <Field label="تلفن">
              <Input
                dir="ltr"
                className="text-left tabular-nums"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="02155667788"
              />
            </Field>
            <Field label="آدرس">
              <Input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={submit}
              disabled={busy}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره
            </Button>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={busy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ قطع دسترسی */}
      <Dialog open={!!blockTarget} onOpenChange={(v) => !v && setBlockTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>قطع دسترسی {blockTarget?.name}</DialogTitle>
            <DialogDescription>
              با قطع دسترسی، کاربران تعمیرگاه فقط به بخش «اشتراک و تمدید» دسترسی دارند و از پورتال
              مشتریان هم حذف می‌شود. دلیل را برای آن‌ها بنویسید.
            </DialogDescription>
          </DialogHeader>
          <Field label="دلیل قطع دسترسی *">
            <Textarea
              rows={3}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="مثلاً پرداخت اشتراک انجام نشده است؛ پس از تسویه دسترسی بازمی‌گردد."
            />
          </Field>
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={doBlock} disabled={blockBusy}>
              {blockBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
              قطع دسترسی
            </Button>
            <Button variant="outline" onClick={() => setBlockTarget(null)} disabled={blockBusy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ لینک اختصاصی (صفحه عمومی تعمیرگاه) */}
      <Dialog open={!!linkTarget} onOpenChange={(v) => !v && setLinkTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>لینک اختصاصی {linkTarget?.name}</DialogTitle>
            <DialogDescription>
              آدرس عمومی این تعمیرگاه که فقط همان تعمیرگاه را نشان می‌دهد — مناسب بیو اینستاگرام و
              کارت ویزیت.
            </DialogDescription>
          </DialogHeader>

          <Field label="لینک اختصاصی (حروف انگلیسی کوچک، عدد و خط تیره)">
            <div dir="ltr" className="flex items-center gap-2">
              <span className="shrink-0 rounded-lg border bg-stone-100 px-2.5 py-2.5 text-sm text-stone-500">
                /g/
              </span>
              <Input
                value={linkSlug}
                onChange={(e) => setLinkSlug(e.target.value)}
                placeholder="alireza-repair"
                className="text-left"
                dir="ltr"
              />
            </div>
          </Field>

          {linkTarget?.slug && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-[11px] font-bold text-emerald-800">آدرس فعلی برای اشتراک‌گذاری:</p>
              <div className="mt-1.5 flex items-center gap-2">
                <Input
                  readOnly
                  dir="ltr"
                  className="text-left text-xs"
                  value={
                    typeof window !== "undefined"
                      ? `${window.location.origin}/g/${linkTarget.slug}`
                      : `/g/${linkTarget.slug}`
                  }
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-emerald-300 text-emerald-700"
                  onClick={async () => {
                    const url = `${
                      typeof window !== "undefined" ? window.location.origin : ""
                    }/g/${linkTarget.slug}`;
                    try {
                      await navigator.clipboard.writeText(url);
                      toast({ title: "کپی شد", description: url });
                    } catch {
                      toast({
                        title: "کپی خودکار ممکن نشد",
                        description: "متن را دستی انتخاب و کپی کنید.",
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  کپی
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border bg-stone-50 p-3">
            <div>
              <p className="text-sm font-medium text-stone-700">نمایش در لیست عمومی پورتال</p>
              <p className="mt-0.5 text-xs text-stone-500">
                خاموش = تعمیرگاه فقط با لینک اختصاصی دیده می‌شود
              </p>
            </div>
            <Switch
              checked={linkTarget?.showInDirectory ?? true}
              onCheckedChange={(v) => linkTarget && toggleDirectory(linkTarget, v)}
              disabled={linkBusy}
            />
          </div>

          <p className="text-xs text-stone-400">خالی گذاشتن و ذخیره = حذف لینک اختصاصی</p>

          <DialogFooter className="gap-2">
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={saveSlug} disabled={linkBusy}>
              {linkBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              ذخیره لینک
            </Button>
            <Button variant="outline" onClick={() => setLinkTarget(null)} disabled={linkBusy}>
              بستن
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- پلن‌های اشتراک ----------

const emptyPlan = { title: "", durationMonths: "1", price: "", discountPercent: "", isActive: true };

export function PlansView({ data }: { data: AdminData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PlanDTO | null>(null);
  const [form, setForm] = useState({ ...emptyPlan });
  const [busy, setBusy] = useState(false);

  // اطلاعات پرداخت (نمایش به تعمیرگاه‌ها هنگام خرید پلن)
  const [payInfo, setPayInfo] = useState(data.paymentInfo ?? "");
  const [payBusy, setPayBusy] = useState(false);

  // تنظیمات پیامک ورود مشتری (کد یکبار مصرف)
  const [smsKey, setSmsKey] = useState(data.sms?.apiKey ?? "");
  const [smsSender, setSmsSender] = useState(data.sms?.sender ?? "");
  const [smsBusy, setSmsBusy] = useState(false);

  async function savePayInfo() {
    setPayBusy(true);
    const result = await updatePaymentSetting({ value: payInfo });
    setPayBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function saveSms() {
    setSmsBusy(true);
    const result = await updateSmsSettings({ apiKey: smsKey, sender: smsSender });
    setSmsBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyPlan });
    setDialogOpen(true);
  }

  function openEdit(p: PlanDTO) {
    setEditing(p);
    setForm({
      title: p.title,
      durationMonths: String(p.durationMonths),
      price: String(p.price),
      discountPercent: p.discountPercent > 0 ? String(p.discountPercent) : "",
      isActive: p.isActive,
    });
    setDialogOpen(true);
  }

  async function submit() {
    setBusy(true);
    const payload = {
      title: form.title,
      durationMonths: Number(form.durationMonths),
      price: form.price,
      discountPercent: form.discountPercent === "" ? 0 : Number(form.discountPercent),
      isActive: form.isActive,
    };
    const result = editing
      ? await updatePlan({ id: editing.id, ...payload })
      : await createPlan({ ...payload });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDialogOpen(false);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">پلن‌های اشتراک</h1>
          <p className="mt-1 text-sm text-stone-500">
            تعریف و مدیریت پلن‌های فروش اشتراک تعمیرگاه‌ها
          </p>
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          پلن جدید
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.plans.map((p) => {
          const isTrial = p.durationMonths <= 0 || p.title === TRIAL_PLAN_TITLE;
          return (
          <div key={p.id} className={`relative rounded-xl border bg-card p-5 shadow-sm ${isTrial ? "border-red-300" : ""}`}>
            {isTrial && (
              <span className="absolute -top-2.5 right-4 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                سیستمی — تستی رایگان
              </span>
            )}
            <div className="flex items-start justify-between">
              <div>
                <p className="font-bold text-stone-800">{p.title}</p>
                <p className="mt-1 text-xs text-stone-500">
                  مدت: {isTrial ? "هفتگی — ۷ روز" : `${p.durationMonths.toLocaleString("fa-IR")} ماه`}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  p.isActive ? "bg-red-100 text-red-700" : "bg-stone-200 text-stone-500"
                }`}
              >
                {p.isActive ? "فعال" : "غیرفعال"}
              </span>
            </div>
            {isTrial ? (
              <p className="mt-4 text-xl font-extrabold text-red-600">رایگان</p>
            ) : (
              <div className="mt-4">
                {p.discountPercent > 0 ? (
                  <>
                    <p className="text-xl font-extrabold tabular-nums text-red-700">
                      {Math.round((p.price * (100 - p.discountPercent)) / 100).toLocaleString("fa-IR")}
                      <span className="mr-1 text-xs font-normal text-stone-400"> تومان</span>
                      <span className="ms-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        {p.discountPercent.toLocaleString("fa-IR")}٪ تخفیف
                      </span>
                    </p>
                    <p className="mt-0.5 text-sm tabular-nums text-stone-400 line-through">
                      {p.price.toLocaleString("fa-IR")} تومان
                    </p>
                  </>
                ) : (
                  <p className="text-xl font-extrabold tabular-nums text-red-700">
                    {p.price.toLocaleString("fa-IR")}
                    <span className="mr-1 text-xs font-normal text-stone-400"> تومان</span>
                  </p>
                )}
              </div>
            )}
            {isTrial ? (
              <p className="mt-4 text-[11px] leading-5 text-stone-400">
                این پلن سیستمی است و به‌صورت خودکار برای همه تعمیرگاه‌ها در دسترس می‌ماند.
              </p>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="mt-4 w-full"
                onClick={() => openEdit(p)}
              >
                <Pencil className="h-3.5 w-3.5" />
                ویرایش پلن
              </Button>
            )}
          </div>
          );
        })}
      </div>

      {/* اطلاعات پرداخت */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-red-700" />
          <h2 className="font-bold text-stone-800">اطلاعات واریز اشتراک</h2>
        </div>
        <p className="mb-3 text-xs text-stone-500">
          این متن در دیالوگ خرید پلن سمت تعمیرگاه نمایش داده می‌شود؛ شماره کارت، نام صاحب حساب و
          راهنمای واریز را اینجا بنویسید.
        </p>
        <Textarea
          rows={3}
          value={payInfo}
          onChange={(e) => setPayInfo(e.target.value)}
          placeholder="مثلاً: شماره کارت 6037-99XX-XXXX-XXXX به نام ... — مبلغ پلن را واریز و شماره پیگیری را در فرم خرید وارد کنید."
        />
        <Button
          className="mt-3 bg-red-600 hover:bg-red-700"
          onClick={savePayInfo}
          disabled={payBusy}
        >
          {payBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          ذخیره اطلاعات پرداخت
        </Button>
      </div>

      {/* تنظیمات پیامک ورود مشتری */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <MessageSquare className="h-5 w-5 text-red-700" />
          <h2 className="font-bold text-stone-800">پیامک ورود مشتریان (کد یکبار مصرف)</h2>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              data.sms?.apiKey
                ? "bg-red-100 text-red-800"
                : "bg-red-100 text-red-800"
            }`}
          >
            {data.sms?.apiKey ? "ارسال واقعی فعال" : "حالت آزمایشی"}
          </span>
        </div>
        <p className="mb-3 text-xs text-stone-500">
          کلید API سرویس پیامک <b>کاوه‌نگار</b> (kavenegar.com) را وارد کنید تا مشتریان هنگام ورود،
          کد را با <b>پیامک</b> یا <b>تماس تلفنی</b> دریافت کنند. تا وقتی خالی باشد «حالت آزمایشی»
          فعال است و کد به‌جای ارسال، در صفحه ورود نمایش داده می‌شود (برای تست بدون هزینه).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="کلید API کاوه‌نگار">
            <Input
              dir="ltr"
              className="text-left"
              value={smsKey}
              onChange={(e) => setSmsKey(e.target.value)}
              placeholder="مثلاً 6B68696A6B..."
            />
          </Field>
          <Field label="شماره خط ارسال (اختیاری)">
            <Input
              dir="ltr"
              className="text-left"
              value={smsSender}
              onChange={(e) => setSmsSender(e.target.value)}
              placeholder="10008663"
            />
          </Field>
        </div>
        <Button
          className="mt-3 bg-red-600 hover:bg-red-700"
          onClick={saveSms}
          disabled={smsBusy}
        >
          {smsBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          ذخیره تنظیمات پیامک
        </Button>
      </div>

      {/* دیالوگ ایجاد/ویرایش پلن */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "ویرایش پلن" : "پلن جدید"}</DialogTitle>
            <DialogDescription>عنوان، مدت و قیمت پلن را تعیین کنید.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="عنوان پلن *">
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="مثلاً سالانه"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="مدت (ماه) *">
                <Input
                  dir="ltr"
                  className="text-left tabular-nums"
                  value={form.durationMonths}
                  onChange={(e) => setForm({ ...form, durationMonths: e.target.value })}
                />
              </Field>
              <Field label="قیمت (تومان) *">
                <AmountInput
                  value={form.price}
                  onChange={(v) => setForm({ ...form, price: v })}
                />
              </Field>
            </div>
            <Field
              label="درصد تخفیف (۰ تا ۹۰)"
              hint="اگر تخفیف بگذارید، قیمت اصلی خط‌خورده و قیمت فروش با درصد تخفیف به تعمیرگاه‌ها نمایش داده می‌شود"
            >
              <Input
                dir="ltr"
                className="text-left tabular-nums"
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
                placeholder="0"
              />
            </Field>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <span className="text-sm font-medium text-stone-700">پلن فعال باشد؟</span>
              <Switch
                checked={form.isActive}
                onCheckedChange={(v) => setForm({ ...form, isActive: v })}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره
            </Button>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={busy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- پشتیبانی کلی: تنظیمات + گفت‌وگو با تعمیرگاه‌ها ----------

export function SupportAdminView({ data }: { data: AdminData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [phone, setPhone] = useState(data.platformSettings.phone);
  const [text, setText] = useState(data.platformSettings.text);
  const [branding, setBranding] = useState(data.platformSettings.invoiceBranding);
  const [busy, setBusy] = useState(false);
  const [activeGarageId, setActiveGarageId] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  // تازه‌سازی خودکار هر ۶ ثانیه تا پیام‌های تعمیرگاه‌ها نزدیک به لحظه‌ای برسند
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 6000);
    return () => clearInterval(t);
  }, [router]);

  // رشته گفت‌وگوی هر تعمیرگاه (پیام‌های PlatformTicket به تفکیک garageId)
  const threads = useMemo(() => {
    const map = new Map<string, typeof data.platformTickets>();
    for (const t of data.platformTickets) {
      const arr = map.get(t.garageId) ?? [];
      arr.push(t);
      map.set(t.garageId, arr);
    }
    return Array.from(map.entries()).map(([garageId, msgs]) => ({
      garageId,
      garageName: msgs[0]?.garageName ?? "—",
      messages: msgs,
      unread: msgs.length > 0 && msgs[msgs.length - 1].sender === "garage",
    }));
  }, [data.platformTickets]);

  const active = threads.find((t) => t.garageId === activeGarageId) ?? threads[0] ?? null;

  async function saveSettings() {
    setBusy(true);
    const result = await updatePlatformSupportSettings({ phone, text, invoiceBranding: branding });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function sendReply() {
    if (!active || !reply.trim()) return;
    setBusy(true);
    const result = await sendAdminTicketReply({ garageId: active.garageId, body: reply });
    setBusy(false);
    if (result.ok) {
      setReply("");
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-800">پشتیبانی کلی</h1>
        <p className="mt-1 text-sm text-stone-500">
          گفت‌وگو با تعمیرگاه‌ها + اطلاعیه پشتیبانی که در پنل همه تعمیرگاه‌ها نمایش داده می‌شود
        </p>
      </div>

      {/* تنظیمات دلخواه مدیر */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-bold text-stone-800">اطلاعیه پشتیبانی شما</h2>
          <p className="text-xs text-stone-500">
            شماره و متن این بخش، در بخش «پشتیبانی» پنل همه تعمیرگاه‌ها نمایش داده می‌شود — به میل خودتان بنویسید.
          </p>
        </div>
        <div className="space-y-4 p-5">
          <Field label="شماره تماس شما (برای تعمیرگاه‌ها)">
            <Input
              dir="ltr"
              className="max-w-xs text-left tabular-nums"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09121234567"
            />
          </Field>
          <Field label="متن دلخواه (چند خطی — هرچیزی که می‌خواهید)">
            <Textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"مثلاً:\nساعات پاسخگویی: ۹ تا ۲۱\nبرای مشکل فوری تماس بگیرید\nاطلاعیه‌های بعدی را همین‌جا می‌نویسم"}
            />
          </Field>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-700">
            <Switch checked={branding} onCheckedChange={setBranding} />
            نمایش نام و پشتیبانی «MyGarage» پایین فاکتورهای تعمیرگاه‌ها
          </label>
          <Button className="bg-red-600 hover:bg-red-700" onClick={saveSettings} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            ذخیره تنظیمات
          </Button>
        </div>
      </div>

      {/* گفت‌وگو با تعمیرگاه‌ها */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-bold text-stone-800">گفت‌وگو با تعمیرگاه‌ها</h2>
          <p className="text-xs text-stone-500">پیام‌های پشتیبانی تعمیرگاه‌ها از اینجا پاسخ داده می‌شود</p>
        </div>
        {threads.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="هنوز پیامی از تعمیرگاه‌ها نیست"
              description="وقتی تعمیرگاهی در بخش پشتیبانی پنلش پیام بدهد، اینجا می‌بینید."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-0 md:grid-cols-[280px_1fr]">
            <div className="custom-scrollbar max-h-96 overflow-y-auto border-b p-2 md:border-b-0 md:border-l">
              {threads.map((t) => (
                <button
                  key={t.garageId}
                  type="button"
                  onClick={() => setActiveGarageId(t.garageId)}
                  className={`mb-1 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-right transition ${
                    active?.garageId === t.garageId ? "bg-red-50 ring-1 ring-red-200" : "hover:bg-stone-50"
                  }`}
                >
                  <span className="truncate text-sm font-semibold text-stone-800">{t.garageName}</span>
                  {t.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />}
                </button>
              ))}
            </div>
            <div className="space-y-3 p-4">
              {active ? (
                <>
                  <div className="custom-scrollbar max-h-80 space-y-3 overflow-y-auto rounded-lg border bg-stone-50/60 p-4">
                    {active.messages.map((m) => {
                      const mine = m.sender === "admin";
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-start" : "justify-end"}`}>
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                              mine
                                ? "rounded-br-sm bg-red-600 text-white"
                                : "rounded-bl-sm border bg-white text-stone-800"
                            }`}
                          >
                            <p className={`mb-1 text-[10px] ${mine ? "text-red-100" : "text-stone-400"}`}>
                              {mine ? "شما (مدیر سیستم)" : "تعمیرگاه"} —{" "}
                              {new Date(m.createdAt).toLocaleString("fa-IR", {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                            <p className="whitespace-pre-wrap">{m.body}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <Textarea
                    rows={2}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder={`پاسخ به ${active.garageName}...`}
                  />
                  <Button
                    size="sm"
                    className="bg-red-600 hover:bg-red-700"
                    onClick={sendReply}
                    disabled={busy || !reply.trim()}
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    ارسال پاسخ
                  </Button>
                </>
              ) : (
                <EmptyState title="یک تعمیرگاه را انتخاب کنید" />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- مشتریان پورتال (مدیریت حساب‌ها توسط مدیر کل) ----------

export function PortalCustomersView({ data }: { data: AdminData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [passTarget, setPassTarget] = useState<{ id: string; fullName: string } | null>(null);
  const [newPass, setNewPass] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; fullName: string; bookings: number } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return data.portalAccounts;
    return data.portalAccounts.filter(
      (a) => a.fullName.includes(q) || a.phone.includes(q)
    );
  }, [data.portalAccounts, search]);

  async function doResetPass() {
    if (!passTarget) return;
    setBusy(true);
    const result = await resetPortalPasswordAdmin({ portalAccountId: passTarget.id, password: newPass });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setPassTarget(null);
      setNewPass("");
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    const result = await deletePortalAccountAdmin(deleteTarget.id);
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDeleteTarget(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">مشتریان پورتال</h1>
          <p className="mt-1 text-sm text-stone-500">
            حساب‌های مشتریان که با شماره موبایل وارد پورتال می‌شوند
          </p>
        </div>
        <Input
          className="w-64"
          placeholder="جست‌وجو: نام یا موبایل..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>مشتری</TableHead>
                <TableHead>موبایل</TableHead>
                <TableHead>تعداد رزرو</TableHead>
                <TableHead>تعمیرگاه‌ها</TableHead>
                <TableHead>ثبت‌نام</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState title="مشتری‌ای یافت نشد" description="با اولین رزرو مشتری، حسابش اینجا ساخته می‌شود." />
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-semibold text-stone-800">{a.fullName}</TableCell>
                  <TableCell dir="ltr" className="text-right tabular-nums text-stone-600">
                    {a.phone}
                  </TableCell>
                  <TableCell className="tabular-nums">{a.bookingsCount.toLocaleString("fa-IR")}</TableCell>
                  <TableCell className="max-w-52 truncate text-xs text-stone-500">
                    {a.garages.join("، ") || "—"}
                  </TableCell>
                  <TableCell>
                    <JalaliText value={a.createdAt} />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setPassTarget({ id: a.id, fullName: a.fullName });
                          setNewPass("");
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        تغییر رمز
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50"
                        onClick={() =>
                          setDeleteTarget({ id: a.id, fullName: a.fullName, bookings: a.bookingsCount })
                        }
                      >
                        <Ban className="h-3.5 w-3.5" />
                        حذف
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={!!passTarget} onOpenChange={(v) => !v && setPassTarget(null)}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>تغییر رمز {passTarget?.fullName}</DialogTitle>
            <DialogDescription>مشتری با این رمز جدید وارد پورتال می‌شود.</DialogDescription>
          </DialogHeader>
          <Field label="رمز جدید (حداقل ۶ کاراکتر)">
            <Input dir="ltr" className="text-left" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
          </Field>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={doResetPass}
              disabled={busy || newPass.trim().length < 6}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره
            </Button>
            <Button variant="outline" onClick={() => setPassTarget(null)} disabled={busy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف حساب مشتری</DialogTitle>
            <DialogDescription>
              حساب «{deleteTarget?.fullName ?? ""}» به‌همراه {deleteTarget?.bookings.toLocaleString("fa-IR") ?? "۰"} رزرو و همه
              گفت‌وگوهایش برای همیشه حذف شود؟ این عمل برگشت‌پذیر نیست.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="destructive"
              onClick={doDelete}
              disabled={busy}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              حذف قطعی
            </Button>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={busy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
