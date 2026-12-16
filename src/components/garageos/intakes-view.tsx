"use client";

// نمای پذیرش خودرو: فهرست، ثبت پذیرش جدید و جزئیات هر پذیرش

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Loader2, ArrowRight, ClipboardList } from "lucide-react";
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
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  EmptyState,
  Field,
  IntakeStatusBadge,
  InvoiceStatusBadge,
  JalaliInput,
  JalaliText,
} from "@/components/garageos/shared";
import { IntakeDetail } from "@/components/garageos/intake-detail";
import { createIntake } from "@/app/actions";
import {
  INTAKE_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  invoiceStatus,
  vehicleLabel,
} from "@/lib/labels";
import { toJalaliDisplay } from "@/lib/jalali";
import type { GarageData, IntakeDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

export function IntakesView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    return data.intakes.filter((i) => {
      if (statusTab !== "ALL" && i.status !== statusTab) return false;
      const q = search.trim();
      if (!q) return true;
      return (
        i.customerName.includes(q) ||
        i.vehicleLabel.includes(q) ||
        (i.vehiclePlate ?? "").includes(q)
      );
    });
  }, [data.intakes, search, statusTab]);

  const selected = data.intakes.find((i) => i.id === selectedId) ?? null;

  // نمای جزئیات پذیرش
  if (selected) {
    return (
      <IntakeDetail
        intake={selected}
        onBack={() => setSelectedId(null)}
        parts={data.parts}
        garageInfo={{
          name: data.garage.name,
          address: data.garage.address,
          phone: data.garage.phone,
          logoData: data.settings.logoData,
          logoMime: data.settings.logoMime,
        }}
        invoiceFooter={data.settings.invoiceFooter}
        platformBranding={data.platformSupport.invoiceBranding}
        platformPhone={data.platformSupport.phone}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">پذیرش خودرو</h1>
          <p className="mt-1 text-sm text-stone-500">
            ثبت پذیرش، مدیریت وضعیت تعمیر و صدور فاکتور
          </p>
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          پذیرش جدید
        </Button>
      </div>

      {/* فیلتر وضعیت */}
      <Tabs value={statusTab} onValueChange={setStatusTab} dir="rtl">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-white border p-1 shadow-sm">
          <TabsTrigger value="ALL">همه</TabsTrigger>
          {Object.entries(INTAKE_STATUS_LABELS).map(([key, label]) => (
            <TabsTrigger key={key} value={key}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="relative">
        <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <Input
          className="pr-9"
          placeholder="جست‌وجو بر اساس خودرو، مشتری یا پلاک..."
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
                <TableHead>مشتری</TableHead>
                <TableHead>تاریخ پذیرش</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead>فاکتور</TableHead>
                <TableHead className="text-left">جزئیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState
                      title="پذیرشی یافت نشد"
                      description="با دکمه «پذیرش جدید» اولین پذیرش را ثبت کنید."
                    />
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((i) => {
                const total = i.items.reduce((s, it) => s + it.totalPrice, 0);
                const payable = Math.max(total - i.discount, 0);
                const invStatus = invoiceStatus(payable, i.paidAmount);
                const hasInvoice = i.items.length > 0;
                return (
                  <TableRow key={i.id}>
                    <TableCell>
                      <p className="font-semibold text-stone-800">{i.vehicleLabel}</p>
                      <p className="text-xs text-stone-400" dir="ltr">
                        {i.vehiclePlate ?? ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p>{i.customerName}</p>
                      <p dir="ltr" className="text-right text-xs tabular-nums text-stone-400">
                        {i.customerPhone}
                      </p>
                    </TableCell>
                    <TableCell>
                      <JalaliText value={i.receivedAt.slice(0, 10)} />
                    </TableCell>
                    <TableCell>
                      <IntakeStatusBadge status={i.status} />
                    </TableCell>
                    <TableCell>
                      {hasInvoice ? (
                        <div className="space-y-1">
                          <InvoiceStatusBadge status={invStatus} />
                          <p className="text-xs tabular-nums text-stone-500">
                            {INVOICE_STATUS_LABELS[invStatus]}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-stone-400">بدون قلم</span>
                      )}
                    </TableCell>
                    <TableCell className="text-left">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedId(i.id)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                        مشاهده
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      <CreateIntakeDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        data={data}
        onDone={() => router.refresh()}
      />
    </div>
  );
}

// ---------- دیالوگ ثبت پذیرش ----------

function CreateIntakeDialog({
  open,
  onOpenChange,
  data,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  data: GarageData;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [customerId, setCustomerId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [problemDesc, setProblemDesc] = useState("");
  const [mileage, setMileage] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [busy, setBusy] = useState(false);

  const customerVehicles = useMemo(() => {
    if (!customerId) return [];
    return data.vehicles.filter((v) => v.customerId === customerId);
  }, [customerId, data.vehicles]);

  function openChanged(v: boolean) {
    if (v) {
      setCustomerId("");
      setVehicleId("");
      setProblemDesc("");
      setMileage("");
      setReceivedDate("");
    }
    onOpenChange(v);
  }

  async function submit() {
    if (!vehicleId) {
      toast({ title: "خطا", description: "خودرو را انتخاب کنید.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const result = await createIntake({
      vehicleId,
      problemDesc,
      mileageIn: mileage ? Number(mileage) : null,
      receivedAtIso: receivedDate.trim() || undefined,
    });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      openChanged(false);
      onDone();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={openChanged}>
      <DialogContent dir="rtl" className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-red-600" />
            پذیرش خودرو جدید
          </DialogTitle>
          <DialogDescription>
            مشتری و خودرو را انتخاب کنید؛ وضعیت اولیه «در انتظار بررسی» خواهد بود.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="مشتری *">
            <Select
              value={customerId}
              onValueChange={(v) => {
                setCustomerId(v);
                setVehicleId("");
              }}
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
          </Field>
          <Field
            label="خودرو *"
            hint={
              customerId && customerVehicles.length === 0
                ? "این مشتری خودرویی ندارد؛ ابتدا از بخش خودروها ثبت کنید."
                : undefined
            }
          >
            <Select value={vehicleId} onValueChange={setVehicleId} disabled={!customerId}>
              <SelectTrigger dir="rtl">
                <SelectValue placeholder="انتخاب خودرو" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                {customerVehicles.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {vehicleLabel(v)} {v.plate ? `— ${v.plate}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="کیلومتر ورودی">
            <Input
              dir="ltr"
              className="text-left tabular-nums"
              value={mileage}
              onChange={(e) => setMileage(e.target.value)}
              placeholder="85000"
            />
          </Field>
          <Field label="شرح مشکل از زبان مشتری">
            <Textarea
              rows={3}
              value={problemDesc}
              onChange={(e) => setProblemDesc(e.target.value)}
              placeholder="مثلاً صدای تق‌تق از جلوی خودرو هنگام دور زدن"
            />
          </Field>
          <Field
            label="تاریخ پذیرش — دستی (اختیاری)"
            hint="اگر خالی بماند، همین امروز ثبت می‌شود — قالب: 1404/08/01"
          >
            <JalaliInput value={receivedDate} onChange={setReceivedDate} />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            ثبت پذیرش
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
