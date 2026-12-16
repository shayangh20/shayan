"use client";

// نماهای پنل تعمیرگاه: داشبورد، مشتریان، خودروها

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Car,
  ClipboardList,
  Banknote,
  Plus,
  Pencil,
  Trash2,
  Search,
  Loader2,
  CalendarClock,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  ConfirmDialog,
  IntakeStatusBadge,
} from "@/components/garageos/shared";
import {
  createCustomer,
  createVehicle,
  updateVehicle,
  deleteVehicle,
} from "@/app/actions";
import { PlateInput, IranPlate } from "@/components/garageos/plate";
import { FUEL_TYPES, GEARBOX_TYPES } from "@/lib/labels";
import { toJalaliDisplay } from "@/lib/jalali";
import type { AnalyticsDTO, GarageData, CustomerDTO, VehicleDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

// ---------- داشبورد تعمیرگاه ----------

export function GarageDashboard({ data }: { data: GarageData }) {
  const latestIntakes = data.intakes.slice(0, 6);
  const sub = data.subscription;
  const daysLeft = sub
    ? Math.ceil(
        (new Date(sub.end + "T00:00:00Z").getTime() - Date.now()) / 86400000
      )
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-800">{data.garage.name}</h1>
        <p className="mt-1 text-sm text-stone-500">خلاصه وضعیت تعمیرگاه شما</p>
      </div>

      {/* وضعیت اشتراک */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
        <div className="flex items-center gap-3">
          <CalendarClock className="h-5 w-5 text-red-700" />
          <div>
            <p className="text-sm font-bold text-red-900">وضعیت اشتراک</p>
            {sub ? (
              <p className="mt-0.5 text-xs text-red-800">
                پلن {sub.planTitle ?? "—"} — اعتبار تا {toJalaliDisplay(sub.end)}
                {daysLeft !== null && ` (${daysLeft.toLocaleString("fa-IR")} روز مانده)`}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-red-800">اشتراک فعالی یافت نشد.</p>
            )}
          </div>
        </div>
        {sub && <SubStatusBadge status={sub.status} />}
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          title="رزرو در انتظار تأیید"
          value={data.stats.pendingBookings.toLocaleString("fa-IR")}
          hint="از پورتال مشتریان"
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatCard
          title="خودروها"
          value={data.stats.vehiclesCount.toLocaleString("fa-IR")}
          icon={<Car className="h-5 w-5" />}
        />
        <StatCard
          title="پذیرش‌های باز"
          value={data.stats.openIntakes.toLocaleString("fa-IR")}
          hint="تحویل‌نشده"
          icon={<ClipboardList className="h-5 w-5" />}
        />
        <StatCard
          title="درآمد پرداختی این ماه"
          value={data.stats.monthRevenue.toLocaleString("fa-IR")}
          hint="تومان"
          icon={<Banknote className="h-5 w-5" />}
        />
      </div>

      {/* نمودار آماری پذیرش و درآمد */}
      <DashboardAnalytics analytics={data.analytics} />

      {/* آخرین پذیرش‌ها */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-bold text-stone-800">آخرین پذیرش‌ها</h2>
        </div>
        <div className="p-4">
          {latestIntakes.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">هنوز پذیرشی ثبت نشده است.</p>
          ) : (
            <div className="space-y-2">
              {latestIntakes.map((i) => (
                <div
                  key={i.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-stone-800">
                      {i.vehicleLabel} — {i.customerName}
                    </p>
                    <p className="text-xs text-stone-500">
                      پذیرش {toJalaliDisplay(i.receivedAt.slice(0, 10))}
                    </p>
                  </div>
                  <IntakeStatusBadge status={i.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- خودروها ----------

const emptyVehicle = {
  customerId: "",
  make: "",
  model: "",
  trim: "",
  year: "",
  color: "",
  plate: "",
  vin: "",
  engineNo: "",
  fuelType: "",
  gearbox: "",
  mileage: "",
  notes: "",
};

export function VehiclesView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleDTO | null>(null);
  const [form, setForm] = useState({ ...emptyVehicle });
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VehicleDTO | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // ثبت سریع مشتری جدید (بدون نیاز به بخش جداگانه مشتریان)
  const [newCustomer, setNewCustomer] = useState(false);
  const [ncName, setNcName] = useState("");
  const [ncPhone, setNcPhone] = useState("");
  // ویرایش نام و شماره مالک در حالت ویرایش خودرو
  const [ecName, setEcName] = useState("");
  const [ecPhone, setEcPhone] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return data.vehicles;
    return data.vehicles.filter(
      (v) =>
        v.make.includes(q) ||
        v.model.includes(q) ||
        v.customerName.includes(q) ||
        (v.plate ?? "").includes(q)
    );
  }, [data.vehicles, search]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyVehicle });
    setNewCustomer(false);
    setNcName("");
    setNcPhone("");
    setEcName("");
    setEcPhone("");
    setDialogOpen(true);
  }

  function openEdit(v: VehicleDTO) {
    setEditing(v);
    const owner = data.customers.find((c) => c.id === v.customerId);
    setForm({
      customerId: v.customerId,
      make: v.make,
      model: v.model,
      trim: v.trim ?? "",
      year: v.year ? String(v.year) : "",
      color: v.color ?? "",
      plate: v.plate ?? "",
      vin: v.vin ?? "",
      engineNo: v.engineNo ?? "",
      fuelType: v.fuelType ?? "",
      gearbox: v.gearbox ?? "",
      mileage: v.mileage ? String(v.mileage) : "",
      notes: v.notes ?? "",
    });
    setEcName(owner?.fullName ?? v.customerName);
    setEcPhone(owner?.phone ?? "");
    setDialogOpen(true);
  }

  async function submit() {
    let customerId = form.customerId;
    if (newCustomer) {
      if (ncName.trim().length < 3 || !ncPhone.trim()) {
        toast({ title: "خطا", description: "نام و شماره تماس مشتری جدید را کامل وارد کنید.", variant: "destructive" });
        return;
      }
      setBusy(true);
      const res = await createCustomer({ fullName: ncName, phone: ncPhone });
      if (!res.ok || !res.id) {
        setBusy(false);
        toast({ title: "خطا", description: res.message ?? "ثبت مشتری ناموفق بود.", variant: "destructive" });
        return;
      }
      customerId = res.id;
    }
    if (!customerId) {
      toast({ title: "خطا", description: "مالک خودرو را انتخاب کنید یا مشتری جدید ثبت کنید.", variant: "destructive" });
      return;
    }
    if (!form.make.trim() || !form.model.trim()) {
      toast({ title: "خطا", description: "سازنده و مدل الزامی است.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const payload = {
      customerId,
      make: form.make,
      model: form.model,
      trim: form.trim,
      year: form.year ? Number(form.year) : null,
      color: form.color,
      plate: form.plate,
      vin: form.vin,
      engineNo: form.engineNo,
      fuelType: form.fuelType,
      gearbox: form.gearbox,
      mileage: form.mileage ? Number(form.mileage) : null,
      notes: form.notes,
      // ویرایش مشخصات مالک فقط در حالت ویرایش خودرو ارسال می‌شود
      ...(editing
        ? { customerFullName: ecName, customerPhone: ecPhone }
        : {}),
    };
    const result = editing
      ? await updateVehicle({ id: editing.id, ...payload })
      : await createVehicle({ ...payload });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDialogOpen(false);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    const result = await deleteVehicle(deleteTarget.id);
    setDeleteBusy(false);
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
          <h1 className="text-xl font-bold text-stone-800">خودروها</h1>
          <p className="mt-1 text-sm text-stone-500">ثبت خودروها با مشخصات کامل و اتصال به مشتری</p>
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          خودرو جدید
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <Input
          className="pr-9"
          placeholder="جست‌وجو بر اساس سازنده، مدل، پلاک یا نام مالک..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>خودرو</TableHead>
                <TableHead>پلاک</TableHead>
                <TableHead>مالک</TableHead>
                <TableHead>رنگ / سوخت</TableHead>
                <TableHead>کیلومتر</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState title="خودرویی یافت نشد" description="با دکمه «خودرو جدید» ثبت کنید." />
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((v) => (
                <TableRow key={v.id}>
                  <TableCell>
                    <p className="font-semibold text-stone-800">
                      {v.make} {v.model} {v.trim ? `— ${v.trim}` : ""}
                    </p>
                    <p className="text-xs text-stone-400">
                      {v.year ? `سال ${v.year.toLocaleString("fa-IR")}` : ""}
                    </p>
                  </TableCell>
                  <TableCell className="py-3">
                    {v.plate ? <IranPlate value={v.plate} size="sm" /> : <span className="text-xs text-stone-400">—</span>}
                  </TableCell>
                  <TableCell>{v.customerName}</TableCell>
                  <TableCell className="text-xs">
                    {[v.color, v.fuelType].filter(Boolean).join(" / ") || "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {v.mileage !== null ? v.mileage.toLocaleString("fa-IR") : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(v)}>
                        <Pencil className="h-3.5 w-3.5" />
                        ویرایش
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50"
                        onClick={() => setDeleteTarget(v)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* دیالوگ ایجاد/ویرایش خودرو */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "ویرایش خودرو" : "خودرو جدید"}</DialogTitle>
            <DialogDescription>مشخصات خودرو و مالک آن را وارد کنید.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="مالک خودرو *">
              <div className="space-y-2">
                <Select
                  value={form.customerId}
                  onValueChange={(v) => setForm({ ...form, customerId: v })}
                  disabled={newCustomer}
                >
                  <SelectTrigger dir="rtl">
                    <SelectValue placeholder="انتخاب مشتری" />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    {data.customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.fullName} — {c.phone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-stone-600">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-red-600"
                    checked={newCustomer}
                    onChange={(e) => setNewCustomer(e.target.checked)}
                    disabled={!!editing}
                  />
                  ثبت مشتری جدید (مشتری حضوری)
                </label>
                {newCustomer && (
                  <div className="grid grid-cols-1 gap-2 rounded-lg border bg-stone-50 p-3">
                    <Input
                      value={ncName}
                      onChange={(e) => setNcName(e.target.value)}
                      placeholder="نام و نام خانوادگی مشتری"
                    />
                    <Input
                      dir="ltr"
                      className="text-left"
                      value={ncPhone}
                      onChange={(e) => setNcPhone(e.target.value)}
                      placeholder="09121234567"
                    />
                  </div>
                )}
                {editing && !newCustomer && (
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-red-200 bg-red-50/50 p-3">
                    <p className="text-xs font-bold text-stone-600">ویرایش نام و شماره مالک:</p>
                    <Input
                      value={ecName}
                      onChange={(e) => setEcName(e.target.value)}
                      placeholder="نام و نام خانوادگی مشتری"
                    />
                    <Input
                      dir="ltr"
                      className="text-left"
                      value={ecPhone}
                      onChange={(e) => setEcPhone(e.target.value)}
                      placeholder="09121234567"
                    />
                    <p className="text-[11px] leading-4 text-stone-500">
                      این تغییرات روی خود «پرونده مشتری» اعمال می‌شود و همهٔ خودروها و پذیرش‌های
                      همان مشتری را به‌روز نگه می‌دارد.
                    </p>
                  </div>
                )}
              </div>
            </Field>
            <Field label="سازنده *">
              <Input
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
                placeholder="مثلاً رنو"
              />
            </Field>
            <Field label="مدل *">
              <Input
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="مثلاً ال۹۰ / Logan"
              />
            </Field>
            <Field label="تیپ">
              <Input
                value={form.trim}
                onChange={(e) => setForm({ ...form, trim: e.target.value })}
                placeholder="مثلاً E2"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="سال">
                <Input
                  dir="ltr"
                  className="text-left tabular-nums"
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  placeholder="1403"
                />
              </Field>
              <Field label="رنگ">
                <Input
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="پلاک">
                <PlateInput
                  value={form.plate}
                  onChange={(v) => setForm({ ...form, plate: v })}
                  optional
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="نوع سوخت">
                <Select
                  value={form.fuelType || undefined}
                  onValueChange={(v) => setForm({ ...form, fuelType: v })}
                >
                  <SelectTrigger dir="rtl">
                    <SelectValue placeholder="انتخاب" />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    {FUEL_TYPES.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="گیربکس">
                <Select
                  value={form.gearbox || undefined}
                  onValueChange={(v) => setForm({ ...form, gearbox: v })}
                >
                  <SelectTrigger dir="rtl">
                    <SelectValue placeholder="انتخاب" />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    {GEARBOX_TYPES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="شماره شاسی (VIN)">
              <Input
                dir="ltr"
                className="text-left"
                value={form.vin}
                onChange={(e) => setForm({ ...form, vin: e.target.value })}
              />
            </Field>
            <Field label="شماره موتور">
              <Input
                dir="ltr"
                className="text-left"
                value={form.engineNo}
                onChange={(e) => setForm({ ...form, engineNo: e.target.value })}
              />
            </Field>
            <Field label="کیلومتر فعلی">
              <Input
                dir="ltr"
                className="text-left tabular-nums"
                value={form.mileage}
                onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                placeholder="85000"
              />
            </Field>
            <Field label="توضیحات">
              <Input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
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

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="حذف خودرو"
        description={`آیا از حذف «${deleteTarget?.make ?? ""} ${deleteTarget?.model ?? ""}» مطمئن هستید؟`}
        onConfirm={doDelete}
        busy={deleteBusy}
      />
    </div>
  );
}

// ---------- نمودار آماری داشبورد: پذیرش و درآمد به تفکیک هفته/ماه/سال ----------

function DashboardAnalytics({ analytics }: { analytics: AnalyticsDTO }) {
  const [range, setRange] = useState<"week" | "month" | "year">("week");
  const [metric, setMetric] = useState<"intakes" | "revenue">("intakes");

  const buckets = analytics[range];
  const values = buckets.map((b) => b[metric]);
  const max = Math.max(...values, 1);
  const total = values.reduce((s, v) => s + v, 0);
  const isRevenue = metric === "revenue";

  return (
    <div className="rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="font-bold text-stone-800">آمار پذیرش و درآمد</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={range} onValueChange={(v) => setRange(v as "week" | "month" | "year")} dir="rtl">
            <TabsList className="h-9">
              <TabsTrigger value="week" className="px-3">هفته</TabsTrigger>
              <TabsTrigger value="month" className="px-3">ماه</TabsTrigger>
              <TabsTrigger value="year" className="px-3">سال</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex overflow-hidden rounded-lg border">
            <button
              type="button"
              onClick={() => setMetric("intakes")}
              className={`px-3 py-1.5 text-xs font-medium ${!isRevenue ? "bg-red-600 text-white" : "bg-white text-stone-600"}`}
            >
              تعداد پذیرش
            </button>
            <button
              type="button"
              onClick={() => setMetric("revenue")}
              className={`px-3 py-1.5 text-xs font-medium ${isRevenue ? "bg-red-600 text-white" : "bg-white text-stone-600"}`}
            >
              درآمد (تومان)
            </button>
          </div>
        </div>
      </div>
      <div className="p-5">
        <div className="flex h-44 items-end gap-[3px]" dir="ltr">
          {buckets.map((b, idx) => {
            const v = b[metric];
            const pct = Math.round((v / max) * 100);
            const showLabel = range === "week" || range === "year" || idx % 5 === 0;
            return (
              <div key={idx} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="pointer-events-none absolute -top-1 hidden whitespace-nowrap rounded bg-stone-900 px-2 py-1 text-[10px] text-white group-hover:block">
                  {b.label}: {v.toLocaleString("fa-IR")}{isRevenue ? " تومان" : " پذیرش"}
                </span>
                <div
                  className="w-full rounded-t bg-red-600/80 transition-all group-hover:bg-red-700"
                  style={{ height: `${Math.max(pct, 1.5)}%`, minHeight: v > 0 ? "3px" : "1px" }}
                />
                <span className={`text-[9px] leading-none text-stone-400 ${showLabel ? "" : "opacity-0"}`}>
                  {b.label}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
          <span>
            جمع {isRevenue ? "درآمد" : "پذیرش‌ها"} در این بازه:{" "}
            <span className="font-bold text-stone-800 tabular-nums">
              {total.toLocaleString("fa-IR")} {isRevenue ? "تومان" : "مورد"}
            </span>
          </span>
          <span>
            بیشترین: {max.toLocaleString("fa-IR")} {isRevenue ? "تومان" : "مورد"}
          </span>
        </div>
      </div>
    </div>
  );
}
