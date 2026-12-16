"use client";

// جزئیات پذیرش: وضعیت تعمیر، اطلاعات خودرو، اقلام فاکتور، پرداخت و چاپ

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Plus,
  Trash2,
  Loader2,
  Printer,
  Car,
  CheckCircle2,
  FileText,
  Upload,
  Download,
  Share2,
  Package,
  Pencil,
  Wallet,
  CalendarClock,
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
  IntakeStatusBadge,
  InvoiceStatusBadge,
  JalaliInput,
  JalaliText,
  Money,
  Field,
  ConfirmDialog,
  AmountInput,
  formatFileSize,
  downloadBase64Pdf,
} from "@/components/garageos/shared";
import { PhotoManager } from "@/components/garageos/photo-manager";
import { InvoiceDocument, type InvoiceGarageInfo } from "@/components/garageos/invoice-document";
import { IranPlate } from "@/components/garageos/plate";
import {
  setIntakeStatus,
  updateIntakeInfo,
  addItem,
  updateItem,
  deleteItem,
  updateInvoice,
  addIntakePayment,
  uploadInvoiceFiles,
  deleteInvoiceFile,
  createPart,
  toggleShareInvoice,
  deleteIntake,
} from "@/app/actions";
import { getInvoiceFileData } from "@/app/portal-actions";
import {
  INTAKE_STATUS_LABELS,
  ITEM_TYPE_LABELS,
  invoiceStatus,
} from "@/lib/labels";
import { toJalaliDisplay, todayTehranIso } from "@/lib/jalali";
import type { IntakeDTO, InvoiceItemDTO, IntakePaymentDTO, PartDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

// مسیرهای پیشنهادی جابه‌جایی وضعیت
const NEXT_STATUS: Record<string, { status: string; label: string }[]> = {
  PENDING_REVIEW: [
    { status: "REPAIRING", label: "شروع تعمیر" },
    { status: "WAITING_PARTS", label: "نیاز به قطعه" },
  ],
  REPAIRING: [
    { status: "WAITING_PARTS", label: "نیاز به قطعه" },
    { status: "READY", label: "آماده تحویل" },
  ],
  WAITING_PARTS: [
    { status: "REPAIRING", label: "ادامه تعمیر" },
    { status: "READY", label: "آماده تحویل" },
  ],
  READY: [{ status: "DELIVERED", label: "تحویل خودرو" }],
  DELIVERED: [],
};

export function IntakeDetail({
  intake,
  onBack,
  parts = [],
  garageInfo,
  invoiceFooter,
  platformBranding = false,
  platformPhone,
}: {
  intake: IntakeDTO;
  onBack: () => void;
  parts?: PartDTO[];
  garageInfo?: InvoiceGarageInfo;
  invoiceFooter?: string | null;
  platformBranding?: boolean;
  platformPhone?: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  // فرم اطلاعات پذیرش
  const [problemDesc, setProblemDesc] = useState(intake.problemDesc ?? "");
  const [diagnosis, setDiagnosis] = useState(intake.diagnosis ?? "");
  const [mileage, setMileage] = useState(intake.mileageIn ? String(intake.mileageIn) : "");
  const [mileageOut, setMileageOut] = useState(intake.mileageOut ? String(intake.mileageOut) : "");
  const [receivedDate, setReceivedDate] = useState(toJalaliDisplay(intake.receivedAt.slice(0, 10)));

  // پرداخت جزئی فاکتور
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");

  // دیالوگ تحویل با تاریخ دستی
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [deliverDate, setDeliverDate] = useState(toJalaliDisplay(todayTehranIso()));

  // فرم قلم جدید
  const [itemType, setItemType] = useState("PART");
  const [itemTitle, setItemTitle] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("");
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState<string>("");
  const [saveToCatalog, setSaveToCatalog] = useState(false);
  const [deleteIntakeOpen, setDeleteIntakeOpen] = useState(false);

  // فرم ویرایش قلم انتخاب‌شده (قطعه/اجرت ثبت‌شده در فاکتور)
  const [editItem, setEditItem] = useState<{
    id: string;
    itemType: string;
    title: string;
    quantity: string;
    unitPrice: string;
  } | null>(null);

  // فرم فاکتور
  const [discount, setDiscount] = useState(String(intake.discount));
  const [invoiceNotes, setInvoiceNotes] = useState(intake.invoiceNotes ?? "");

  const [deleteItemId, setDeleteItemId] = useState<string | null>(null);
  const [deleteFileId, setDeleteFileId] = useState<string | null>(null);

  const totals = useMemo(() => {
    const itemsTotal = intake.items.reduce((s, it) => s + it.totalPrice, 0);
    const payable = Math.max(itemsTotal - intake.discount, 0);
    const remaining = Math.max(payable - intake.paidAmount, 0);
    return { itemsTotal, payable, remaining, status: invoiceStatus(payable, intake.paidAmount) };
  }, [intake]);

  /** ردیف‌های پرداخت با «مانده از قبل» هر پرداخت — پذیرش‌های قدیمی بدون ردیف، یک ردیف اولیه می‌گیرند */
  const paymentRows: { id: string; amount: number; note: string | null; createdAt: string; remainingBefore: number }[] =
    useMemo(() => {
      const rows: IntakePaymentDTO[] = [...intake.payments];
      if (rows.length === 0 && intake.paidAmount > 0) {
        rows.unshift({
          id: "legacy",
          amount: intake.paidAmount,
          note: "پرداخت اولیه (پیش از ارتقای سامانه)",
          createdAt: intake.receivedAt,
        });
      }
      let running = 0;
      return rows.map((p) => {
        const remainingBefore = Math.max(totals.payable - running, 0);
        running += p.amount;
        return { ...p, remainingBefore };
      });
    }, [intake, totals.payable]);

  async function changeStatus(status: string) {
    // تحویل خودرو: اول تاریخ دستی پرسیده می‌شود
    if (status === "DELIVERED" && intake.status !== "DELIVERED") {
      setDeliverDate(toJalaliDisplay(todayTehranIso()));
      setDeliverOpen(true);
      return;
    }
    setBusy(status);
    const result = await setIntakeStatus({ id: intake.id, status });
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function confirmDeliver() {
    setBusy("status");
    const result = await setIntakeStatus({ id: intake.id, status: "DELIVERED", dateIso: deliverDate });
    setBusy(null);
    if (result.ok) {
      setDeliverOpen(false);
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function saveInfo() {
    setBusy("info");
    const result = await updateIntakeInfo({
      id: intake.id,
      problemDesc,
      diagnosis,
      mileageIn: mileage ? Number(mileage) : null,
      mileageOut: mileageOut ? Number(mileageOut) : null,
      receivedAtIso: receivedDate,
    });
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function submitPayment() {
    if (!payAmount.trim()) {
      toast({ title: "خطا", description: "مبلغ پرداخت را وارد کنید.", variant: "destructive" });
      return;
    }
    setBusy("pay");
    const result = await addIntakePayment({ intakeId: intake.id, amount: payAmount, note: payNote });
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setPayAmount("");
      setPayNote("");
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function submitItem() {
    if (!itemTitle.trim()) {
      toast({ title: "خطا", description: "عنوان قلم را وارد کنید.", variant: "destructive" });
      return;
    }
    setBusy("item");
    const result = await addItem({
      intakeId: intake.id,
      itemType,
      title: itemTitle,
      quantity: Number(itemQty) || 1,
      unitPrice: itemPrice,
    });
    // ذخیره در انبار قطعات برای استفاده بعدی (اختیاری)
    if (result.ok && saveToCatalog && garageInfo) {
      await createPart({ title: itemTitle, kind: itemType, unitPrice: itemPrice || "0" });
    }
    setBusy(null);
    if (result.ok) {
      toast({
        title: "انجام شد",
        description: saveToCatalog && result.ok ? result.message + " (در انبار هم ذخیره شد)" : result.message,
      });
      setItemTitle("");
      setItemQty("1");
      setItemPrice("");
      setSaveToCatalog(false);
      setSelectedPartId("");
      setItemDialogOpen(false);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  /** انتخاب قطعه از انبار → پر شدن خودکار فرم */
  function pickPart(partId: string) {
    setSelectedPartId(partId);
    const p = parts.find((x) => x.id === partId);
    if (!p) return;
    setItemType(p.kind);
    setItemTitle(p.title);
    setItemPrice(String(p.unitPrice));
    setItemQty("1");
  }

  /** ویرایش قلم ثبت‌شده فاکتور */
  function openEditItem(it: InvoiceItemDTO) {
    setEditItem({
      id: it.id,
      itemType: it.itemType,
      title: it.title,
      quantity: String(it.quantity),
      unitPrice: String(it.unitPrice),
    });
  }

  async function submitEditItem() {
    if (!editItem) return;
    if (!editItem.title.trim()) {
      toast({ title: "خطا", description: "عنوان قلم را وارد کنید.", variant: "destructive" });
      return;
    }
    setBusy("edit-item");
    const result = await updateItem({
      id: editItem.id,
      itemType: editItem.itemType,
      title: editItem.title,
      quantity: Number(editItem.quantity) || 1,
      unitPrice: editItem.unitPrice || "0",
    });
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setEditItem(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doDeleteIntake() {
    setBusy("del-intake");
    const result = await deleteIntake(intake.id);
    setBusy(null);
    setDeleteIntakeOpen(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      onBack();
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doShareToggle(share: boolean) {
    setBusy("share");
    const result = await toggleShareInvoice({ intakeId: intake.id, share });
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function removeItem() {
    if (!deleteItemId) return;
    setBusy("del-item");
    const result = await deleteItem(deleteItemId);
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDeleteItemId(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function saveInvoice() {
    setBusy("invoice");
    const result = await updateInvoice({
      intakeId: intake.id,
      discount,
      invoiceNotes,
    });
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  // ---------- فایل‌های PDF فاکتور ----------

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);

  /** خواندن فایل به base64 (بدون پیشوند dataURL) */
  function readAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
      reader.onerror = () => reject(new Error("read-failed"));
      reader.readAsDataURL(file);
    });
  }

  async function handlePdfFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setPdfBusy(true);
    try {
      const items: { name: string; size: number; data: string }[] = [];
      for (const file of Array.from(files).slice(0, 10)) {
        if (file.size > 8 * 1024 * 1024) {
          toast({ title: "خطا", description: `حجم «${file.name}» بیش از ۸ مگابایت است.`, variant: "destructive" });
          continue;
        }
        const data = await readAsBase64(file);
        items.push({ name: file.name, size: file.size, data });
      }
      if (items.length === 0) {
        setPdfBusy(false);
        return;
      }
      const result = await uploadInvoiceFiles(intake.id, items);
      if (result.ok) {
        toast({ title: "انجام شد", description: result.message });
        router.refresh();
      } else {
        toast({ title: "خطا", description: result.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "خطا", description: "خواندن فایل ناموفق بود.", variant: "destructive" });
    }
    setPdfBusy(false);
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  }

  async function downloadFile(fileId: string, fileName: string) {
    if (downloadingFileId) return;
    setDownloadingFileId(fileId);
    const result = await getInvoiceFileData(fileId);
    setDownloadingFileId(null);
    if (result.ok && result.data) {
      const ok = downloadBase64Pdf(result.data, result.fileName ?? fileName);
      if (!ok) toast({ title: "خطا", description: "ذخیره فایل ناموفق بود.", variant: "destructive" });
    } else {
      toast({ title: "خطا", description: result.message ?? "دریافت فایل ناموفق بود.", variant: "destructive" });
    }
  }

  async function removeFile() {
    if (!deleteFileId) return;
    setBusy("del-file");
    const result = await deleteInvoiceFile(deleteFileId);
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDeleteFileId(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      {/* سربرگ */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowRight className="h-4 w-4" />
            بازگشت به فهرست
          </Button>
          <h1 className="text-lg font-bold text-stone-800">
            پذیرش {intake.vehicleLabel}
          </h1>
          <IntakeStatusBadge status={intake.status} />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            چاپ فاکتور
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-red-200 text-red-600 hover:bg-red-50"
            onClick={() => setDeleteIntakeOpen(true)}
            disabled={busy !== null}
          >
            <Trash2 className="h-4 w-4" />
            حذف پذیرش
          </Button>
        </div>
      </div>

      {/* مسیر وضعیت */}
      {NEXT_STATUS[intake.status]?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4 shadow-sm no-print">
          <span className="text-sm font-medium text-stone-600">اقدام سریع:</span>
          {NEXT_STATUS[intake.status].map((n) => (
            <Button
              key={n.status}
              size="sm"
              className="bg-red-600 hover:bg-red-700"
              onClick={() => changeStatus(n.status)}
              disabled={busy !== null}
            >
              {busy === n.status && <Loader2 className="h-4 w-4 animate-spin" />}
              {n.label}
            </Button>
          ))}
          <div className="ms-auto">
            <Select value={intake.status} onValueChange={(v) => changeStatus(v)} disabled={busy !== null}>
              <SelectTrigger className="h-9 w-44" dir="rtl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir="rtl">
                {Object.entries(INTAKE_STATUS_LABELS).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {intake.status === "DELIVERED" && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 no-print">
          <CheckCircle2 className="h-5 w-5" />
          این خودرو در تاریخ <JalaliText value={intake.deliveredAt?.slice(0, 10)} /> تحویل داده شده است.
        </div>
      )}

      {/* مشخصات خودرو و مشتری + اطلاعات پذیرش */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Car className="h-4 w-4 text-red-700" />
            <h2 className="font-bold text-stone-800">مشخصات خودرو و مشتری</h2>
          </div>
          <dl className="space-y-2 text-sm">
            <Row label="خودرو" value={intake.vehicleLabel} />
            <div className="flex items-center justify-between gap-2">
              <dt className="shrink-0 text-stone-500">پلاک</dt>
              <dd>
                {intake.vehiclePlate ? (
                  <IranPlate value={intake.vehiclePlate} size="sm" />
                ) : (
                  <span className="text-stone-400">—</span>
                )}
              </dd>
            </div>
            <Row label="مشتری" value={intake.customerName} />
            <Row label="تلفن مشتری" value={intake.customerPhone} ltr />
            <Row label="تاریخ پذیرش" value={toJalaliDisplay(intake.receivedAt.slice(0, 10))} />
            <Row
              label="کیلومتر ورودی"
              value={intake.mileageIn ? intake.mileageIn.toLocaleString("fa-IR") : "—"}
            />
            <Row
              label="کیلومتر خروجی"
              value={intake.mileageOut ? intake.mileageOut.toLocaleString("fa-IR") : "—"}
            />
          </dl>
        </div>

        <div className="rounded-xl border bg-card p-5 shadow-sm no-print">
          <h2 className="mb-3 font-bold text-stone-800">شرح مشکل و نتیجه بررسی</h2>
          <div className="space-y-3">
            <Field label="شرح مشکل از زبان مشتری">
              <Textarea
                rows={4}
                value={problemDesc}
                onChange={(e) => setProblemDesc(e.target.value)}
              />
            </Field>
            <Field label="نتیجه بررسی / کارشناسی">
              <Textarea
                rows={2}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="مثلاً تعویض سیبک جلو چپ لازم است"
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="کیلومتر ورودی">
                <Input
                  dir="ltr"
                  className="text-left tabular-nums"
                  value={mileage}
                  onChange={(e) => setMileage(e.target.value)}
                />
              </Field>
              <Field label="کیلومتر خروجی">
                <Input
                  dir="ltr"
                  className="text-left tabular-nums"
                  value={mileageOut}
                  onChange={(e) => setMileageOut(e.target.value)}
                  placeholder="هنگام تحویل خودرو"
                />
              </Field>
              <div className="flex items-end">
                <Button
                  className="w-full bg-red-600 hover:bg-red-700"
                  onClick={saveInfo}
                  disabled={busy !== null}
                >
                  {busy === "info" && <Loader2 className="h-4 w-4 animate-spin" />}
                  ذخیره اطلاعات
                </Button>
              </div>
            </div>
            <Field label="تاریخ پذیرش — قابل وارد کردن دستی" hint="قالب: 1404/08/01 — خالی یعنی بدون تغییر">
              <JalaliInput value={receivedDate} onChange={setReceivedDate} />
            </Field>
          </div>
        </div>
      </div>

      {/* اقلام فاکتور */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 no-print">
          <h2 className="font-bold text-stone-800">قطعات مصرفی و خدمات</h2>
          <Button
            size="sm"
            className="bg-red-600 hover:bg-red-700"
            onClick={() => setItemDialogOpen(true)}
            disabled={busy !== null}
          >
            <Plus className="h-4 w-4" />
            افزودن قلم
          </Button>
        </div>
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>نوع</TableHead>
                <TableHead>عنوان</TableHead>
                <TableHead>تعداد</TableHead>
                <TableHead>قیمت واحد</TableHead>
                <TableHead>جمع</TableHead>
                <TableHead className="no-print text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {intake.items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-stone-400">
                    هنوز قطعه یا خدمتی ثبت نشده است.
                  </TableCell>
                </TableRow>
              )}
              {intake.items.map((it) => (
                <TableRow key={it.id}>
                  <TableCell>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        it.itemType === "PART"
                          ? "bg-orange-100 text-orange-800"
                          : "bg-teal-100 text-teal-800"
                      }`}
                    >
                      {ITEM_TYPE_LABELS[it.itemType] ?? it.itemType}
                    </span>
                  </TableCell>
                  <TableCell className="font-medium text-stone-800">{it.title}</TableCell>
                  <TableCell className="tabular-nums">{it.quantity.toLocaleString("fa-IR")}</TableCell>
                  <TableCell>
                    <Money value={it.unitPrice} />
                  </TableCell>
                  <TableCell>
                    <Money value={it.totalPrice} />
                  </TableCell>
                  <TableCell className="no-print text-left">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditItem(it)}
                        disabled={busy !== null}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        ویرایش
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50"
                        onClick={() => setDeleteItemId(it.id)}
                        disabled={busy !== null}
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

      {/* عکس‌های خودرو */}
      <PhotoManager intakeId={intake.id} photos={intake.photos} />

      {/* فاکتور */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* فاکتور چاپی (سند جدید) */}
        <div className="space-y-3">
          <div className="print-area">
            <InvoiceDocument
              garage={garageInfo ?? { name: "تعمیرگاه" }}
              intake={{
                number: intake.id.slice(-8).toUpperCase(),
                receivedAt: intake.receivedAt,
                customerName: intake.customerName,
                customerPhone: intake.customerPhone,
                vehicleLabel: intake.vehicleLabel,
                vehiclePlate: intake.vehiclePlate,
                mileageIn: intake.mileageIn,
                mileageOut: intake.mileageOut,
                items: intake.items,
                discount: intake.discount,
                paidAmount: intake.paidAmount,
                invoiceNotes: intake.invoiceNotes,
              }}
              footer={invoiceFooter}
              branding={platformBranding}
              platformPhone={platformPhone}
            />
          </div>
          <p className="flex items-center justify-between rounded-lg border bg-stone-50 px-3 py-2 text-xs text-stone-500 no-print">
            <span className="flex items-center gap-1.5">
              <InvoiceStatusBadge status={totals.status} />
            </span>
            <span>وضعیت فاکتور — قابل چاپ با دکمه «چاپ فاکتور»</span>
          </p>
        </div>

        {/* ویرایش فاکتور */}
        <div className="rounded-xl border bg-card p-5 shadow-sm no-print">
          <h2 className="mb-3 font-bold text-stone-800">تسویه فاکتور</h2>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="تخفیف (تومان)">
                <AmountInput value={discount} onChange={setDiscount} placeholder="0" />
              </Field>
              <Field label="مانده فعلی (تومان)">
                <div className="flex h-9 items-center rounded-md border bg-stone-50 px-3">
                  <span className={`font-bold tabular-nums ${totals.remaining > 0 ? "text-red-700" : "text-emerald-700"}`}>
                    {totals.remaining.toLocaleString("fa-IR")}
                  </span>
                </div>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-stone-50 p-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-stone-400">جمع اقلام</p>
                <p className="font-bold tabular-nums text-stone-800">{totals.itemsTotal.toLocaleString("fa-IR")}</p>
              </div>
              <div>
                <p className="text-stone-400">قابل پرداخت</p>
                <p className="font-bold tabular-nums text-stone-800">{totals.payable.toLocaleString("fa-IR")}</p>
              </div>
              <div>
                <p className="text-stone-400">پرداخت‌شده</p>
                <p className="font-bold tabular-nums text-emerald-700">{intake.paidAmount.toLocaleString("fa-IR")}</p>
              </div>
              <div>
                <p className="text-stone-400">مانده</p>
                <p className={`font-bold tabular-nums ${totals.remaining > 0 ? "text-red-700" : "text-emerald-700"}`}>
                  {totals.remaining.toLocaleString("fa-IR")}
                </p>
              </div>
            </div>
            <Field label="توضیحات نهایی فاکتور">
              <Textarea
                rows={2}
                value={invoiceNotes}
                onChange={(e) => setInvoiceNotes(e.target.value)}
                placeholder="مثلاً گارانتی قطعات ۳ ماه است"
              />
            </Field>
            <Button
              className="w-full bg-red-600 hover:bg-red-700"
              onClick={saveInvoice}
              disabled={busy !== null}
            >
              {busy === "invoice" && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره فاکتور
            </Button>
            {/* اشتراک‌گذاری فاکتور سایت با مشتری در پورتال */}
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-dashed bg-stone-50 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-red-600"
                checked={intake.shareInvoice}
                onChange={(e) => doShareToggle(e.target.checked)}
                disabled={busy !== null}
              />
              <span className="flex-1 text-stone-700">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Share2 className="h-3.5 w-3.5 text-red-700" />
                  نمایش این فاکتور در پورتال مشتری
                </span>
                <span className="mt-1 block text-xs text-stone-500">
                  مشتری همین فاکتور سایت را مستقیم در پورتال خود می‌بیند و می‌تواند چاپ کند.
                </span>
              </span>
            </label>

            {/* پرداخت‌های ثبت‌شده فاکتور + ثبت پرداخت جزئی */}
            <div className="rounded-lg border">
              <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-bold text-stone-700">
                <Wallet className="h-4 w-4 text-red-700" />
                پرداخت‌های فاکتور
              </div>
              {paymentRows.length === 0 ? (
                <p className="px-3 py-3 text-xs text-stone-400">هنوز پرداختی ثبت نشده است.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {paymentRows.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold tabular-nums text-stone-800">
                          {p.amount.toLocaleString("fa-IR")}
                        </span>
                        {p.note && <span className="text-xs text-stone-400">{p.note}</span>}
                      </div>
                      <div className="text-xs text-stone-500">
                        مانده از قبل: <b className="tabular-nums">{p.remainingBefore.toLocaleString("fa-IR")}</b>
                        {" — "}
                        {toJalaliDisplay(p.createdAt.slice(0, 10))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="space-y-2 border-t bg-stone-50/60 p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Field label="مبلغ این پرداخت (تومان)">
                    <AmountInput
                      value={payAmount}
                      onChange={setPayAmount}
                      placeholder={totals.remaining > 0 ? String(totals.remaining) : "0"}
                    />
                  </Field>
                  <Field label="توضیح پرداخت (اختیاری)">
                    <Input
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="نقدی / کارتخوان / شماره پیگیری"
                    />
                  </Field>
                </div>
                <p className="text-xs text-stone-400">
                  نیازی به پرداخت کامل نیست — هر مبلغی که مشتری می‌دهد را ثبت کنید؛ مانده خودکار
                  به‌روز می‌شود و در فهرست «مانده از قبل» هر پرداخت دیده می‌شود.
                </p>
                <Button
                  size="sm"
                  className="w-full bg-emerald-600 hover:bg-emerald-700"
                  onClick={submitPayment}
                  disabled={busy !== null || totals.remaining <= 0}
                >
                  {busy === "pay" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                  ثبت پرداخت
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* دیالوگ تحویل با تاریخ دستی */}
      <Dialog open={deliverOpen} onOpenChange={setDeliverOpen}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-red-600" />
              تحویل خودرو — تاریخ تحویل
            </DialogTitle>
            <DialogDescription>
              تاریخ تحویل را دستی وارد کنید (مثلاً روزی که واقعاً خودرو تحویل شد)؛ خالی بگذارید تا
              امروز ثبت شود.
            </DialogDescription>
          </DialogHeader>
          <Field label="تاریخ تحویل">
            <JalaliInput value={deliverDate} onChange={setDeliverDate} />
          </Field>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={confirmDeliver}
              disabled={busy !== null}
            >
              {busy === "status" && <Loader2 className="h-4 w-4 animate-spin" />}
              ثبت تحویل
            </Button>
            <Button variant="outline" onClick={() => setDeliverOpen(false)} disabled={busy !== null}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* فایل‌های PDF فاکتور */}
      <div className="rounded-xl border bg-card p-5 shadow-sm no-print">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold text-stone-800">
            <FileText className="h-4 w-4 text-red-700" />
            فایل PDF فاکتور
          </h2>
          <Button
            size="sm"
            className="bg-red-600 hover:bg-red-700"
            onClick={() => pdfInputRef.current?.click()}
            disabled={pdfBusy || busy !== null}
          >
            {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            افزودن فایل PDF
          </Button>
        </div>
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => handlePdfFiles(e.target.files)}
        />
        <p className="mb-3 text-xs text-stone-400">
          فاکتور رسمی یا هر سند PDF مربوط به این پذیرش را بارگذاری کنید (حداکثر ۸ مگابایت برای هر فایل). مشتری می‌تواند این فایل‌ها را در پورتال خود دانلود کند.
        </p>
        {intake.invoiceFiles.length === 0 ? (
          <p className="rounded-lg border border-dashed py-6 text-center text-sm text-stone-400">
            هنوز فایل PDF بارگذاری نشده است.
          </p>
        ) : (
          <ul className="space-y-2">
            {intake.invoiceFiles.map((f) => (
              <li
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50/60 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-red-500" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-stone-800" title={f.fileName}>
                      {f.fileName}
                    </p>
                    <p className="text-[11px] text-stone-400">
                      {formatFileSize(f.size)} — <JalaliText value={f.createdAt.slice(0, 10)} />
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-red-200 text-red-700 hover:bg-red-50"
                    onClick={() => downloadFile(f.id, f.fileName)}
                    disabled={downloadingFileId !== null}
                    title="دانلود فایل"
                  >
                    {downloadingFileId === f.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    دانلود
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-red-200 text-red-600 hover:bg-red-50"
                    onClick={() => setDeleteFileId(f.id)}
                    disabled={busy !== null}
                    title="حذف فایل"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* دیالوگ افزودن قلم */}
      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>افزودن قلم به فاکتور</DialogTitle>
            <DialogDescription>قطعه مصرفی یا خدمت/اجرت ثبت کنید.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {parts.length > 0 && (
              <Field label="انتخاب از انبار قطعات (پر کردن خودکار فرم)">
                <Select value={selectedPartId} onValueChange={pickPart}>
                  <SelectTrigger dir="rtl">
                    <SelectValue placeholder="یک قطعه/خدمت ذخیره‌شده انتخاب کنید..." />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    {parts.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        <span className="flex items-center gap-2">
                          <Package className="h-3.5 w-3.5 text-red-700" />
                          {p.title} — {p.unitPrice.toLocaleString("fa-IR")} تومان
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label="نوع قلم *">
              <Select value={itemType} onValueChange={setItemType}>
                <SelectTrigger dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="PART">قطعه مصرفی</SelectItem>
                  <SelectItem value="SERVICE">خدمت / اجرت</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="عنوان *">
              <Input
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="مثلاً لنت ترمز جلو"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="تعداد *">
                <Input
                  dir="ltr"
                  className="text-left tabular-nums"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                />
              </Field>
              <Field label="قیمت واحد (تومان) *">
                <AmountInput
                  value={itemPrice}
                  onChange={setItemPrice}
                  placeholder="2500000"
                />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-red-600"
                checked={saveToCatalog}
                onChange={(e) => setSaveToCatalog(e.target.checked)}
              />
              <span className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-red-700" />
                ذخیره در انبار قطعات (برای انتخاب سریع بعدی)
              </span>
            </label>
          </div>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submitItem} disabled={busy !== null}>
              {busy === "item" && <Loader2 className="h-4 w-4 animate-spin" />}
              افزودن
            </Button>
            <Button variant="outline" onClick={() => setItemDialogOpen(false)}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ ویرایش قلم انتخاب‌شده */}
      <Dialog open={!!editItem} onOpenChange={(v) => !v && setEditItem(null)}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>ویرایش قلم فاکتور</DialogTitle>
            <DialogDescription>
              تعداد، قیمت یا عنوان این قلم را اصلاح کنید؛ جمع فاکتور خودبه‌خود به‌روز می‌شود.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="نوع قلم">
              <Select
                value={editItem?.itemType ?? "PART"}
                onValueChange={(v) => setEditItem((f) => (f ? { ...f, itemType: v } : f))}
              >
                <SelectTrigger dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="PART">قطعه مصرفی</SelectItem>
                  <SelectItem value="SERVICE">خدمت / اجرت</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="عنوان">
              <Input
                value={editItem?.title ?? ""}
                onChange={(e) => setEditItem((f) => (f ? { ...f, title: e.target.value } : f))}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="تعداد *">
                <Input
                  dir="ltr"
                  className="text-left tabular-nums"
                  value={editItem?.quantity ?? "1"}
                  onChange={(e) => setEditItem((f) => (f ? { ...f, quantity: e.target.value } : f))}
                />
              </Field>
              <Field label="قیمت واحد (تومان) *">
                <AmountInput
                  value={editItem?.unitPrice ?? ""}
                  onChange={(v) => setEditItem((f) => (f ? { ...f, unitPrice: v } : f))}
                />
              </Field>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={submitEditItem}
              disabled={busy !== null}
            >
              {busy === "edit-item" && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره تغییرات
            </Button>
            <Button variant="outline" onClick={() => setEditItem(null)} disabled={busy !== null}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteItemId}
        onOpenChange={(v) => !v && setDeleteItemId(null)}
        title="حذف قلم"
        description="این قلم از فاکتور حذف شود؟"
        onConfirm={removeItem}
        busy={busy === "del-item"}
      />

      <ConfirmDialog
        open={!!deleteFileId}
        onOpenChange={(v) => !v && setDeleteFileId(null)}
        title="حذف فایل PDF"
        description="این فایل PDF برای همیشه حذف شود؟ مشتری دیگر آن را نمی‌بیند."
        onConfirm={removeFile}
        busy={busy === "del-file"}
      />

      <ConfirmDialog
        open={deleteIntakeOpen}
        onOpenChange={(v) => !v && setDeleteIntakeOpen(false)}
        title="حذف کامل پذیرش"
        description={`پذیرش ${intake.vehicleLabel} به‌همراه همه اقلام فاکتور، عکس‌ها و فایل‌های PDF آن برای همیشه حذف شود؟ این عمل برگشت‌پذیر نیست.`}
        onConfirm={doDeleteIntake}
        busy={busy === "del-intake"}
      />
    </div>
  );
}

function Row({
  label,
  value,
  ltr,
  bold,
}: {
  label: string;
  value: string;
  ltr?: boolean;
  bold?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-dashed border-stone-100 pb-1.5">
      <dt className="text-stone-500">{label}</dt>
      <dd
        className={`text-stone-800 ${ltr ? "text-left tabular-nums" : ""} ${
          bold ? "font-bold" : "font-medium"
        }`}
        dir={ltr ? "ltr" : undefined}
      >
        {value}
      </dd>
    </div>
  );
}
