"use client";

// اسناد مالی و انبار — فاکتورهای فروش، فاکتورهای خرید و مدیریت موجودی انبار
// قوانین: خروج قطعه فقط با فاکتور فروش (لحظه تحویل)؛ خرید پیش‌نویس اثری روی موجودی ندارد

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  Loader2,
  Printer,
  ClipboardList,
  Receipt,
  Package,
  AlertTriangle,
  History,
  Pencil,
  CheckCircle2,
  XCircle,
  Download,
  Upload,
  FileText,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyState,
  Field,
  IntakeStatusBadge,
  InvoiceStatusBadge,
  JalaliText,
  ConfirmDialog,
  AmountInput,
} from "@/components/garageos/shared";
import { IntakeDetail } from "@/components/garageos/intake-detail";
import {
  createPurchaseInvoice,
  updatePurchaseInvoice,
  finalizePurchaseInvoice,
  cancelPurchaseInvoice,
  deletePurchaseInvoice,
  uploadPurchaseFiles,
  deletePurchaseFile,
  getPurchaseFileData,
  manualStockIn,
  setStockByCount,
  listStockMovements,
} from "@/app/inventory-actions";
import { createPart, updatePart } from "@/app/actions";
import { invoiceStatus } from "@/lib/labels";
import { formatToman } from "@/lib/jalali";
import type {
  GarageData,
  IntakeDTO,
  PartDTO,
  PurchaseInvoiceDTO,
  StockMovementDTO,
} from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

const PURCHASE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "پیش‌نویس",
  FINALIZED: "نهایی",
  CANCELLED: "لغو‌شده",
};

const MOVEMENT_LABELS: Record<string, string> = {
  INIT: "تنظیم شمارش",
  MANUAL_IN: "ورود دستی",
  PURCHASE: "فاکتور خرید",
  PURCHASE_REVERSE: "برگشت خرید",
  SALE: "فروش",
  SALE_REVERSE: "برگشت فروش",
};

const ITEM_KIND_LABELS: Record<string, string> = { PART: "قطعه", SERVICE: "خدمت" };

/** دانلود base64 به‌عنوان فایل (PDF یا تصویر) */
function downloadBase64(data: string, fileName: string, mime: string): boolean {
  try {
    const blob = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

function StatusChip({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: "bg-stone-200 text-stone-600",
    FINALIZED: "bg-emerald-100 text-emerald-700",
    CANCELLED: "bg-red-100 text-red-700",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status] ?? styles.DRAFT}`}>
      {PURCHASE_STATUS_LABELS[status] ?? status}
    </span>
  );
}

// =================-tab فاکتورهای فروش =================

function SalesTab({ data }: { data: GarageData }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = data.intakes.find((i) => i.id === selectedId) ?? null;

  if (selected) {
    return (
      <IntakeDetail
        intake={selected}
        onBack={() => setSelectedId(null)}
        parts={data.parts}
        garageInfo={{ name: data.garage.name }}
        invoiceFooter={data.settings.invoiceFooter}
      />
    );
  }

  const sorted = [...data.intakes].sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-5 text-emerald-900">
        <b>قانون انبار:</b> موجودی قطعات فقط هنگام <b>تحویل خودرو</b> (نهایی‌شدن فاکتور فروش) از انبار
        کم می‌شود؛ پذیرشِ در جریان و پیش‌نویس اثری روی موجودی ندارد. پرداخت‌ها را از داخل فاکتور ثبت کنید.
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>شماره</TableHead>
                <TableHead>مشتری / خودرو</TableHead>
                <TableHead>تاریخ پذیرش</TableHead>
                <TableHead>قابل پرداخت</TableHead>
                <TableHead>پرداخت‌شده</TableHead>
                <TableHead>مانده</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8}>
                    <EmptyState title="فاکتور فروشی ثبت نشده" description="با ثبت پذیرش، فاکتور فروش ساخته می‌شود." />
                  </TableCell>
                </TableRow>
              )}
              {sorted.map((i) => {
                const itemsTotal = i.items.reduce((s, it) => s + it.totalPrice, 0);
                const payable = Math.max(itemsTotal - i.discount, 0);
                const remaining = Math.max(payable - i.paidAmount, 0);
                return (
                  <TableRow key={i.id}>
                    <TableCell className="font-mono text-xs text-stone-500">{i.id.slice(-8).toUpperCase()}</TableCell>
                    <TableCell>
                      <p className="font-semibold text-stone-800">{i.customerName}</p>
                      <p className="mt-0.5 text-xs text-stone-500">{i.vehicleLabel}</p>
                    </TableCell>
                    <TableCell className="text-xs"><JalaliText value={i.receivedAt.slice(0, 10)} /></TableCell>
                    <TableCell className="tabular-nums">{payable.toLocaleString("fa-IR")}</TableCell>
                    <TableCell className="tabular-nums text-emerald-700">{i.paidAmount.toLocaleString("fa-IR")}</TableCell>
                    <TableCell className={`tabular-nums font-bold ${remaining > 0 ? "text-red-700" : "text-emerald-700"}`}>
                      {remaining.toLocaleString("fa-IR")}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <InvoiceStatusBadge status={invoiceStatus(payable, i.paidAmount)} />
                        <IntakeStatusBadge status={i.status} />
                      </div>
                    </TableCell>
                    <TableCell className="text-left">
                      <Button size="sm" variant="outline" onClick={() => setSelectedId(i.id)}>
                        <Printer className="h-3.5 w-3.5" />
                        مشاهده و چاپ
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

// =================-tab فاکتورهای خرید =================

type PurchaseItemRow = { key: number; partId: string; title: string; quantity: string; unitPrice: string };

const emptyPurchaseForm = {
  vendorName: "",
  vendorPhone: "",
  paymentStatus: "UNPAID",
  note: "",
};

function PurchaseInvoiceDialog({
  open,
  onOpenChange,
  data,
  editing,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  data: GarageData;
  editing: PurchaseInvoiceDTO | null;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const [form, setForm] = useState({ ...emptyPurchaseForm });
  const [items, setItems] = useState<PurchaseItemRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [rowKey, setRowKey] = useState(1);

  const partOptions = data.parts.filter((p) => p.kind === "PART");

  function openChanged(v: boolean) {
    if (v) {
      if (editing) {
        setForm({
          vendorName: editing.vendorName,
          vendorPhone: editing.vendorPhone ?? "",
          paymentStatus: editing.paymentStatus,
          note: editing.note ?? "",
        });
        setItems(
          editing.items.map((it, idx) => ({
            key: idx + 1,
            partId: it.partId ?? "",
            title: it.title,
            quantity: String(it.quantity),
            unitPrice: String(it.unitPrice),
          }))
        );
        setRowKey(editing.items.length + 1);
      } else {
        setForm({ ...emptyPurchaseForm });
        setItems([{ key: 0, partId: "", title: "", quantity: "1", unitPrice: "" }]);
        setRowKey(1);
      }
    }
    onOpenChange(v);
  }

  function patchItem(key: number, patch: Partial<PurchaseItemRow>) {
    setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function pickPart(key: number, partId: string) {
    const p = partOptions.find((x) => x.id === partId);
    if (!p) return;
    patchItem(key, { partId, title: p.title, unitPrice: String(p.buyPrice ?? p.unitPrice) });
  }

  const total = items.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0), 0);

  async function submit() {
    if (!form.vendorName.trim()) {
      toast({ title: "خطا", description: "نام فروشنده را وارد کنید.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const payload = {
      vendorName: form.vendorName,
      vendorPhone: form.vendorPhone,
      paymentStatus: form.paymentStatus,
      note: form.note,
      items: items.map((r) => ({
        partId: r.partId || null,
        title: r.title,
        quantity: Number(r.quantity) || 1,
        unitPrice: r.unitPrice,
      })),
    };
    const result = editing
      ? await updatePurchaseInvoice({ id: editing.id, ...payload })
      : await createPurchaseInvoice(payload);
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      onOpenChange(false);
      onDone();
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={openChanged}>
      <DialogContent dir="rtl" className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-red-600" />
            {editing ? "ویرایش فاکتور خرید" : "فاکتور خرید جدید"}
          </DialogTitle>
          <DialogDescription>
            خرید از فروشنده قطعات را ثبت کنید؛ با «نهایی‌سازی» موجودی انبار خودکار بالا می‌رود.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="نام فروشنده *">
              <Input value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} />
            </Field>
            <Field label="تلفن فروشنده">
              <Input dir="ltr" className="text-left" value={form.vendorPhone} onChange={(e) => setForm({ ...form, vendorPhone: e.target.value })} />
            </Field>
          </div>
          <Field label="وضعیت پرداخت به فروشنده">
            <Select value={form.paymentStatus} onValueChange={(v) => setForm({ ...form, paymentStatus: v })}>
              <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="UNPAID">پرداخت‌نشده</SelectItem>
                <SelectItem value="PAID">پرداخت‌شده</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <div className="rounded-lg border">
            <div className="flex items-center justify-between border-b px-3 py-2">
              <p className="text-sm font-bold text-stone-700">قطعات خریداری‌شده</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setItems((rows) => [...rows, { key: rowKey, partId: "", title: "", quantity: "1", unitPrice: "" }]);
                  setRowKey((k) => k + 1);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                افزودن ردیف
              </Button>
            </div>
            <div className="space-y-3 p-3">
              {items.map((r) => (
                <div key={r.key} className="grid grid-cols-1 gap-2 rounded-lg border bg-stone-50/60 p-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <Field label="انتخاب از انبار">
                      <Select
                        value={r.partId || undefined}
                        onValueChange={(v) => pickPart(r.key, v)}
                      >
                        <SelectTrigger dir="rtl"><SelectValue placeholder="قطعه جدید / انتخاب" /></SelectTrigger>
                        <SelectContent dir="rtl">
                          {partOptions.map((p) => (
                            <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <div className="sm:col-span-4">
                    <Field label="عنوان قطعه *">
                      <Input
                        value={r.title}
                        onChange={(e) => patchItem(r.key, { title: e.target.value, partId: "" })}
                        placeholder="مثلاً لنت جلو پراید"
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-1">
                    <Field label="تعداد">
                      <Input dir="ltr" className="text-left tabular-nums" value={r.quantity} onChange={(e) => patchItem(r.key, { quantity: e.target.value })} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="قیمت واحد">
                      <AmountInput value={r.unitPrice} onChange={(v) => patchItem(r.key, { unitPrice: v })} />
                    </Field>
                  </div>
                  <div className="flex items-end justify-end sm:col-span-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-600 hover:bg-red-50"
                      onClick={() => setItems((rows) => rows.filter((x) => x.key !== r.key))}
                      disabled={items.length <= 1}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-stone-500">
                مبلغ کل: <b className="tabular-nums">{total.toLocaleString("fa-IR")}</b> تومان — قطعه‌ای که در انبار نیست
                با همین عنوان هنگام نهایی‌سازی خودکار به انبار اضافه می‌شود.
              </p>
            </div>
          </div>

          <Field label="یادداشت">
            <Textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            ذخیره فاکتور
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PurchaseFilesDialog({
  invoice,
  onOpenChange,
}: {
  invoice: PurchaseInvoiceDTO | null;
  onOpenChange: (v: boolean) => void;
}) {
  // باز/بسته شدن فقط از طریق onOpenChange(false)
  const { toast } = useToast();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  async function readAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
      reader.onerror = () => reject(new Error("read-failed"));
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || !invoice) return;
    setBusy(true);
    try {
      const payload: { name: string; size: number; data: string; mime: string }[] = [];
      for (const file of Array.from(files).slice(0, 10)) {
        if (file.size > 8 * 1024 * 1024) {
          toast({ title: "خطا", description: `حجم «${file.name}» بیش از ۸ مگابایت است.`, variant: "destructive" });
          continue;
        }
        payload.push({
          name: file.name,
          size: file.size,
          data: await readAsBase64(file),
          mime: file.type || "application/pdf",
        });
      }
      if (payload.length > 0) {
        const result = await uploadPurchaseFiles(invoice.id, payload);
        if (result.ok) {
          toast({ title: "انجام شد", description: result.message });
          router.refresh();
        } else {
          toast({ title: "خطا", description: result.message, variant: "destructive" });
        }
      }
    } catch {
      toast({ title: "خطا", description: "خواندن فایل ناموفق بود.", variant: "destructive" });
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function download(fileId: string, fileName: string, mime: string) {
    if (downloadingId) return;
    setDownloadingId(fileId);
    const result = await getPurchaseFileData(fileId);
    setDownloadingId(null);
    if (result.ok && result.data) {
      const ok = downloadBase64(result.data, result.fileName ?? fileName, result.mime ?? mime);
      if (!ok) toast({ title: "خطا", description: "ذخیره فایل ناموفق بود.", variant: "destructive" });
    } else {
      toast({ title: "خطا", description: result.message ?? "دریافت فایل ناموفق بود.", variant: "destructive" });
    }
  }

  async function remove(fileId: string) {
    const result = await deletePurchaseFile(fileId);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={!!invoice} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-red-600" />
            پیوست‌های فاکتور {invoice?.vendorName ?? ""}
          </DialogTitle>
          <DialogDescription>تصویر یا PDF فاکتور فروشنده را ضمیمه کنید (حداکثر ۸ مگابایت هر فایل).</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {invoice && invoice.files.length > 0 && (
            <ul className="divide-y rounded-lg border text-sm">
              {invoice.files.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="truncate text-stone-700">{f.fileName}</span>
                  <span className="flex items-center gap-1">
                    <Button size="sm" variant="outline" onClick={() => download(f.id, f.fileName, f.mime)} disabled={downloadingId !== null}>
                      {downloadingId === f.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    </Button>
                    <Button size="sm" variant="outline" className="border-red-200 text-red-600 hover:bg-red-50" onClick={() => remove(f.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Button className="w-full bg-red-600 hover:bg-red-700" onClick={() => inputRef.current?.click()} disabled={busy || !invoice}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            بارگذاری پیوست جدید
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PurchasesTab({ data }: { data: GarageData }) {
  const { toast } = useToast();
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PurchaseInvoiceDTO | null>(null);
  const [filesFor, setFilesFor] = useState<PurchaseInvoiceDTO | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseInvoiceDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseInvoiceDTO | null>(null);
  const [finalizeTarget, setFinalizeTarget] = useState<PurchaseInvoiceDTO | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }
  function openEdit(inv: PurchaseInvoiceDTO) {
    setEditing(inv);
    setDialogOpen(true);
  }

  async function runAction(id: string, fn: () => Promise<{ ok: boolean; message?: string }>) {
    setBusyId(id);
    const result = await fn();
    setBusyId(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
    return result.ok;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-5 text-emerald-900">
          <b>قانون:</b> فاکتور پیش‌نویس روی موجودی اثری ندارد؛ با «نهایی‌سازی» قطعات وارد انبار می‌شوند و
          با «لغو» فاکتور نهایی، موجودی برمی‌گردد — همه چیز در دفتر تاریخچه ثبت می‌شود.
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          فاکتور خرید جدید
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>شماره</TableHead>
                <TableHead>فروشنده</TableHead>
                <TableHead>اقلام</TableHead>
                <TableHead>مبلغ کل</TableHead>
                <TableHead>پرداخت</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead>تاریخ</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.purchases.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8}>
                    <EmptyState title="فاکتور خریدی ثبت نشده" description="خرید قطعات از فروشندگان را اینجا ثبت کنید." />
                  </TableCell>
                </TableRow>
              )}
              {data.purchases.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono text-xs text-stone-500">{inv.id.slice(-8).toUpperCase()}</TableCell>
                  <TableCell>
                    <p className="font-semibold text-stone-800">{inv.vendorName}</p>
                    {inv.vendorPhone && <p dir="ltr" className="mt-0.5 text-left text-xs text-stone-500">{inv.vendorPhone}</p>}
                  </TableCell>
                  <TableCell className="text-xs text-stone-600">
                    {inv.items.length.toLocaleString("fa-IR")} ردیف
                  </TableCell>
                  <TableCell className="tabular-nums font-bold">{inv.total.toLocaleString("fa-IR")}</TableCell>
                  <TableCell>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${inv.paymentStatus === "PAID" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {inv.paymentStatus === "PAID" ? "پرداخت‌شده" : "پرداخت‌نشده"}
                    </span>
                  </TableCell>
                  <TableCell><StatusChip status={inv.status} /></TableCell>
                  <TableCell className="text-xs"><JalaliText value={inv.createdAt.slice(0, 10)} /></TableCell>
                  <TableCell className="text-left">
                    <div className="flex flex-wrap justify-end gap-1">
                      {inv.status === "DRAFT" && (
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700"
                          onClick={() => setFinalizeTarget(inv)}
                          disabled={busyId === inv.id}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          نهایی‌سازی
                        </Button>
                      )}
                      {inv.status !== "CANCELLED" && (
                        <Button size="sm" variant="outline" onClick={() => openEdit(inv)} disabled={busyId === inv.id}>
                          <Pencil className="h-3.5 w-3.5" />
                          ویرایش
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setFilesFor(inv)}>
                        <FileText className="h-3.5 w-3.5" />
                        پیوست {inv.files.length > 0 ? `(${inv.files.length.toLocaleString("fa-IR")})` : ""}
                      </Button>
                      {inv.status !== "CANCELLED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-600 hover:bg-red-50"
                          onClick={() => setCancelTarget(inv)}
                          disabled={busyId === inv.id}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          لغو
                        </Button>
                      )}
                      {inv.status !== "FINALIZED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-600 hover:bg-red-50"
                          onClick={() => setDeleteTarget(inv)}
                          disabled={busyId === inv.id}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      <PurchaseInvoiceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        data={data}
        editing={editing}
        onDone={() => router.refresh()}
      />
      <PurchaseFilesDialog invoice={filesFor} onOpenChange={(v) => { if (!v) setFilesFor(null); }} />

      <ConfirmDialog
        open={finalizeTarget !== null}
        title="نهایی‌سازی فاکتور خرید"
        description={
          finalizeTarget
            ? `با نهایی‌سازی، ${finalizeTarget.items.length.toLocaleString("fa-IR")} ردیف قطعه وارد انبار می‌شود (مبلغ ${finalizeTarget.total.toLocaleString("fa-IR")} تومان). این اقدام قابل بازگشت فوری است؛ برای برگشت موجودی باید فاکتور را لغو کنید. ادامه می‌دهید؟`
            : ""
        }
        confirmLabel="نهایی‌سازی و ورود به انبار"
        tone="primary"
        onConfirm={async () => {
          const target = finalizeTarget;
          setFinalizeTarget(null);
          if (target) await runAction(target.id, () => finalizePurchaseInvoice(target.id));
        }}
        onOpenChange={(v) => { if (!v) setFinalizeTarget(null); }}
      />
      <ConfirmDialog
        open={cancelTarget !== null}
        title="لغو فاکتور خرید"
        description={
          cancelTarget?.status === "FINALIZED"
            ? "این فاکتور نهایی شده است؛ با لغو، قطعات واردشده از انبار کم می‌شود و در تاریخچه ثبت می‌ماند. ادامه می‌دهید؟"
            : "این فاکتور پیش‌نویس است و موجودی تغییر نمی‌کند. لغو شود؟"
        }
        confirmLabel="لغو فاکتور"
        onConfirm={async () => {
          const target = cancelTarget;
          setCancelTarget(null);
          if (target) await runAction(target.id, () => cancelPurchaseInvoice(target.id));
        }}
        onOpenChange={(v) => { if (!v) setCancelTarget(null); }}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        title="حذف فاکتور خرید"
        description="این فاکتور حذف می‌شود و قابل بازگشت نیست. ادامه می‌دهید؟"
        confirmLabel="حذف"
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) await runAction(target.id, () => deletePurchaseInvoice(target.id));
        }}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
      />
    </div>
  );
}

// =================-tab انبار قطعات =================

function MovementHistoryDialog({
  part,
  onOpenChange,
}: {
  part: PartDTO | null;
  onOpenChange: (v: boolean) => void;
}) {
  const [movements, setMovements] = useState<StockMovementDTO[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!part) {
      setMovements(null);
      return;
    }
    setLoading(true);
    listStockMovements(part.id).then((result) => {
      setMovements(result.movements ?? []);
      setLoading(false);
    });
  }, [part]);

  return (
    <Dialog open={!!part} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-red-600" />
            تاریخچه انبار «{part?.title ?? ""}»
          </DialogTitle>
          <DialogDescription>
            موجودی فعلی: {part ? part.stock.toLocaleString("fa-IR") : "—"} — آخرین ۱۰۰ حرکت
          </DialogDescription>
        </DialogHeader>
        {loading || movements === null ? (
          <p className="py-6 text-center text-sm text-stone-400"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></p>
        ) : movements.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-400">هنوز حرکتی ثبت نشده است.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {movements.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div>
                  <p className="font-medium text-stone-800">{MOVEMENT_LABELS[m.kind] ?? m.kind}</p>
                  {m.note && <p className="mt-0.5 text-xs text-stone-400">{m.note}</p>}
                </div>
                <div className="text-left">
                  <p className={`tabular-nums font-bold ${m.delta > 0 ? "text-emerald-700" : m.delta < 0 ? "text-red-700" : "text-stone-400"}`}>
                    {m.delta > 0 ? "+" : ""}{m.delta.toLocaleString("fa-IR")}
                  </p>
                  <p className="text-[11px] text-stone-400"><JalaliText value={m.createdAt.slice(0, 10)} /></p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StockTab({ data }: { data: GarageData }) {
  const { toast } = useToast();
  const router = useRouter();
  const [historyFor, setHistoryFor] = useState<PartDTO | null>(null);
  const [editTarget, setEditTarget] = useState<PartDTO | null>(null);
  const [editForm, setEditForm] = useState({ title: "", kind: "PART", unitPrice: "", buyPrice: "", minStock: "", note: "" });
  const [inTarget, setInTarget] = useState<PartDTO | null>(null);
  const [inQty, setInQty] = useState("");
  const [inNote, setInNote] = useState("");
  const [countTarget, setCountTarget] = useState<PartDTO | null>(null);
  const [counted, setCounted] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({ title: "", kind: "PART", unitPrice: "", note: "" });
  const [busy, setBusy] = useState(false);

  const partItems = data.parts.filter((p) => p.kind === "PART");
  const lowStock = partItems.filter((p) => p.minStock > 0 && p.stock <= p.minStock);

  function openEdit(p: PartDTO) {
    setEditTarget(p);
    setEditForm({
      title: p.title,
      kind: p.kind,
      unitPrice: String(p.unitPrice),
      buyPrice: p.buyPrice ? String(p.buyPrice) : "",
      minStock: String(p.minStock),
      note: p.note ?? "",
    });
  }

  async function submitEdit() {
    if (!editTarget) return;
    setBusy(true);
    const result = await updatePart({
      id: editTarget.id,
      title: editForm.title,
      kind: editForm.kind,
      unitPrice: editForm.unitPrice,
      note: editForm.note,
      minStock: editForm.minStock === "" ? 0 : Number(editForm.minStock),
      buyPrice: editForm.buyPrice === "" ? null : editForm.buyPrice,
    });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setEditTarget(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function submitNew() {
    setBusy(true);
    const result = await createPart({ title: newForm.title, kind: newForm.kind, unitPrice: newForm.unitPrice, note: newForm.note });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setNewOpen(false);
      setNewForm({ title: "", kind: "PART", unitPrice: "", note: "" });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function submitStockIn() {
    if (!inTarget) return;
    setBusy(true);
    const result = await manualStockIn({ partId: inTarget.id, qty: inQty, note: inNote });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setInTarget(null);
      setInQty("");
      setInNote("");
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function submitCount() {
    if (!countTarget) return;
    setBusy(true);
    const result = await setStockByCount({ partId: countTarget.id, counted, note: "" });
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setCountTarget(null);
      setCounted("");
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-5 text-amber-900">
          <b>قوانین انبار:</b> خروج قطعه فقط با فاکتور فروش انجام می‌شود؛ ورود با فاکتور خرید یا ثبت
          دستی. اگر موجودی منفی شد یعنی فروشی بدون فاکتور خرید ثبت نشده انجام شده است.
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={() => setNewOpen(true)}>
          <Plus className="h-4 w-4" />
          قطعه جدید
        </Button>
      </div>

      {lowStock.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <span>
            <b>هشدار کمبود موجودی:</b>{" "}
            {lowStock.map((p) => `${p.title} (${p.stock.toLocaleString("fa-IR")} از ${p.minStock.toLocaleString("fa-IR")})`).join(" — ")}
          </span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>قطعه</TableHead>
                <TableHead>موجودی</TableHead>
                <TableHead>حد هشدار</TableHead>
                <TableHead>قیمت خرید</TableHead>
                <TableHead>قیمت فروش</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {partItems.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState title="قطعه‌ای در انبار نیست" description="قطعات را ثبت کنید یا با فاکتور خرید وارد انبار کنید." />
                  </TableCell>
                </TableRow>
              )}
              {partItems.map((p) => (
                <TableRow key={p.id} className={p.minStock > 0 && p.stock <= p.minStock ? "bg-red-50/60" : ""}>
                  <TableCell className="font-semibold text-stone-800">{p.title}</TableCell>
                  <TableCell>
                    <span className={`tabular-nums font-bold ${p.stock < 0 ? "text-red-700" : p.minStock > 0 && p.stock <= p.minStock ? "text-amber-700" : "text-emerald-700"}`}>
                      {p.stock.toLocaleString("fa-IR")}
                    </span>
                    {p.stock < 0 && <span className="ms-1 text-[11px] text-red-500">(خرید ثبت‌نشده)</span>}
                  </TableCell>
                  <TableCell className="tabular-nums text-stone-500">{p.minStock > 0 ? p.minStock.toLocaleString("fa-IR") : "—"}</TableCell>
                  <TableCell className="tabular-nums text-stone-600">{p.buyPrice ? p.buyPrice.toLocaleString("fa-IR") : "—"}</TableCell>
                  <TableCell className="tabular-nums text-stone-600">{p.unitPrice.toLocaleString("fa-IR")}</TableCell>
                  <TableCell className="text-left">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => { setInTarget(p); setInQty(""); setInNote(""); }}>
                        <Plus className="h-3.5 w-3.5" />
                        ورود دستی
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { setCountTarget(p); setCounted(String(p.stock)); }}>
                        <ClipboardList className="h-3.5 w-3.5" />
                        شمارش
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setHistoryFor(p)}>
                        <History className="h-3.5 w-3.5" />
                        تاریخچه
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <MovementHistoryDialog part={historyFor} onOpenChange={(v) => { if (!v) setHistoryFor(null); }} />

      {/* ویرایش قطعه */}
      <Dialog open={editTarget !== null} onOpenChange={(v) => { if (!v) setEditTarget(null); }}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>ویرایش «{editTarget?.title ?? ""}»</DialogTitle>
            <DialogDescription>قیمت‌ها و حد هشدار کمبود موجودی را تنظیم کنید.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="نام قطعه *">
              <Input value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="نوع">
                <Select value={editForm.kind} onValueChange={(v) => setEditForm({ ...editForm, kind: v })}>
                  <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="PART">قطعه</SelectItem>
                    <SelectItem value="SERVICE">خدمت</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="قیمت فروش (تومان)">
                <AmountInput value={editForm.unitPrice} onChange={(v) => setEditForm({ ...editForm, unitPrice: v })} />
              </Field>
              <Field label="قیمت خرید (تومان)">
                <AmountInput value={editForm.buyPrice} onChange={(v) => setEditForm({ ...editForm, buyPrice: v })} />
              </Field>
              <Field label="حد هشدار موجودی">
                <Input dir="ltr" className="text-left tabular-nums" value={editForm.minStock} onChange={(e) => setEditForm({ ...editForm, minStock: e.target.value })} placeholder="0" />
              </Field>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submitEdit} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره
            </Button>
            <Button variant="outline" onClick={() => setEditTarget(null)} disabled={busy}>انصراف</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ورود دستی */}
      <Dialog open={inTarget !== null} onOpenChange={(v) => { if (!v) setInTarget(null); }}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-emerald-600" />
              ورود دستی «{inTarget?.title ?? ""}»
            </DialogTitle>
            <DialogDescription>
              برای خریدهای بدون فاکتور، هدیه یا اصلاح شمارش به بالا. موجودی فعلی:{" "}
              <b className="tabular-nums">{inTarget?.stock.toLocaleString("fa-IR") ?? "—"}</b>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="تعداد ورود *">
              <Input dir="ltr" className="text-left tabular-nums" value={inQty} onChange={(e) => setInQty(e.target.value)} placeholder="2" />
            </Field>
            <Field label="توضیح (اختیاری)">
              <Input value={inNote} onChange={(e) => setInNote(e.target.value)} placeholder="مثلاً خرید از بازار" />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={submitStockIn} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ثبت ورود
            </Button>
            <Button variant="outline" onClick={() => setInTarget(null)} disabled={busy}>انصراف</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* شمارش فیزیکی */}
      <Dialog open={countTarget !== null} onOpenChange={(v) => { if (!v) setCountTarget(null); }}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>تنظیم موجودی با شمارش فیزیکی</DialogTitle>
            <DialogDescription>
              «{countTarget?.title ?? ""}» — موجودی ثبت‌شده:{" "}
              <b className="tabular-nums">{countTarget?.stock.toLocaleString("fa-IR") ?? "—"}</b>. عدد واقعی روی قفسه را وارد کنید؛
              تفاوت در تاریخچه ثبت می‌شود.
            </DialogDescription>
          </DialogHeader>
          <Field label="شمارش واقعی *">
            <Input dir="ltr" className="text-left tabular-nums" value={counted} onChange={(e) => setCounted(e.target.value)} />
          </Field>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submitCount} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ثبت شمارش
            </Button>
            <Button variant="outline" onClick={() => setCountTarget(null)} disabled={busy}>انصراف</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* قطعه جدید */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-red-600" />
              قطعه یا خدمت جدید
            </DialogTitle>
            <DialogDescription>خدمات موجودی انبار ندارند و در خروج فاکتور فروش هم حساب نمی‌شوند.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="نام *">
              <Input value={newForm.title} onChange={(e) => setNewForm({ ...newForm, title: e.target.value })} placeholder="مثلاً فیلتر روغن" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="نوع">
                <Select value={newForm.kind} onValueChange={(v) => setNewForm({ ...newForm, kind: v })}>
                  <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="PART">قطعه</SelectItem>
                    <SelectItem value="SERVICE">خدمت</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="قیمت فروش (تومان)">
                <AmountInput value={newForm.unitPrice} onChange={(v) => setNewForm({ ...newForm, unitPrice: v })} />
              </Field>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submitNew} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره
            </Button>
            <Button variant="outline" onClick={() => setNewOpen(false)} disabled={busy}>انصراف</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ================= نمای اصلی =================

export function FinancialView({ data }: { data: GarageData }) {
  const [tab, setTab] = useState<"sales" | "purchases" | "stock">("sales");

  const tabs: { key: "sales" | "purchases" | "stock"; label: string; icon: React.ReactNode }[] = [
    { key: "sales", label: "فاکتورهای فروش", icon: <Printer className="h-4 w-4" /> },
    { key: "purchases", label: "فاکتورهای خرید", icon: <Receipt className="h-4 w-4" /> },
    { key: "stock", label: "انبار قطعات", icon: <Package className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">اسناد مالی و انبار</h1>
          <p className="mt-1 text-sm text-stone-500">
            فاکتورهای فروش و خرید با اتصال هوشمند به موجودی انبار
          </p>
        </div>
        <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-1.5 shadow-sm">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                tab === t.key ? "bg-red-600 text-white" : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "sales" && <SalesTab data={data} />}
      {tab === "purchases" && <PurchasesTab data={data} />}
      {tab === "stock" && <StockTab data={data} />}
    </div>
  );
}
