"use client";

// مدیریت رزروهای آنلاین مشتریان در پنل تعمیرگاه: تأیید، رد، تبدیل به پذیرش

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, X, ArrowLeftCircle, Loader2, Phone } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  ConfirmDialog,
} from "@/components/garageos/shared";
import {
  confirmBooking,
  rejectBooking,
  convertBookingToIntake,
} from "@/app/actions";
import { bookingDateLabel } from "@/lib/schedule";
import type { BookingDTO, GarageData } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

const BOOKING_STATUS_LABELS: Record<string, string> = {
  PENDING: "در انتظار تأیید",
  CONFIRMED: "تأییدشده",
  CONVERTED: "تبدیل به پذیرش",
  REJECTED: "ردشده",
  CANCELLED: "لغوشده توسط مشتری",
};

const BOOKING_STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-red-100 text-red-800 border-red-200",
  CONFIRMED: "bg-red-100 text-red-800 border-red-200",
  CONVERTED: "bg-sky-100 text-sky-800 border-sky-200",
  REJECTED: "bg-red-100 text-red-700 border-red-200",
  CANCELLED: "bg-stone-200 text-stone-600 border-stone-300",
};

function BookingStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        BOOKING_STATUS_COLORS[status] ?? "bg-stone-100 text-stone-700 border-stone-200"
      }`}
    >
      {BOOKING_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function BookingsView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [statusTab, setStatusTab] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<BookingDTO | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<BookingDTO | null>(null);
  const [confirmMsg, setConfirmMsg] = useState("");

  const activeBookings = useMemo(
    () => data.bookings.filter((b) => ["PENDING", "CONFIRMED"].includes(b.status)),
    [data.bookings]
  );
  const archivedBookings = useMemo(
    () => data.bookings.filter((b) => !["PENDING", "CONFIRMED"].includes(b.status)),
    [data.bookings]
  );

  const list = statusTab === "ACTIVE" ? activeBookings : statusTab === "ARCHIVED" ? archivedBookings : data.bookings;
  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return list;
    return list.filter(
      (b) =>
        b.customerName.includes(q) ||
        b.customerPhone.includes(q) ||
        b.vehicleLabel.includes(q)
    );
  }, [list, search]);

  async function doConfirm() {
    if (!confirmTarget) return;
    setBusy(confirmTarget.id);
    const result = await confirmBooking(confirmTarget.id, confirmMsg || undefined);
    setBusy(null);
    setConfirmTarget(null);
    setConfirmMsg("");
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doReject() {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast({ title: "خطا", description: "دلیل رد شدن را برای مشتری بنویسید.", variant: "destructive" });
      return;
    }
    setBusy(rejectTarget.id);
    const result = await rejectBooking(rejectTarget.id, rejectReason);
    setBusy(null);
    setRejectTarget(null);
    setRejectReason("");
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doConvert(b: BookingDTO) {
    setBusy(b.id);
    const result = await convertBookingToIntake(b.id);
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message + " — در تب پذیرش خودرو ببینید." });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-800">رزروهای مشتریان</h1>
        <p className="mt-1 text-sm text-stone-500">
          نوبت‌های آنلاین ثبت‌شده از پورتال مشتریان — پس از تأیید، به پذیرش خودرو تبدیل کنید.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={statusTab} onValueChange={setStatusTab} dir="rtl">
          <TabsList className="h-auto flex-wrap gap-1 border bg-white p-1 shadow-sm">
            <TabsTrigger value="ACTIVE">
              فعال ({activeBookings.length.toLocaleString("fa-IR")})
            </TabsTrigger>
            <TabsTrigger value="ARCHIVED">
              بایگانی ({archivedBookings.length.toLocaleString("fa-IR")})
            </TabsTrigger>
            <TabsTrigger value="ALL">همه</TabsTrigger>
          </TabsList>
        </Tabs>
        <Input
          className="w-64"
          placeholder="جست‌وجو: نام، موبایل یا خودرو..."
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
                <TableHead>خودرو</TableHead>
                <TableHead>زمان نوبت</TableHead>
                <TableHead>شرح مشکل</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead className="text-left">اقدام</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState
                      title="رزروی یافت نشد"
                      description="مشتریان از پورتال مشتریان برای شما نوبت رزرو می‌کنند و اینجا نمایش داده می‌شود."
                    />
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <p className="font-semibold text-stone-800">{b.customerName}</p>
                    <p dir="ltr" className="text-right text-xs tabular-nums text-stone-500">
                      {b.customerPhone}
                    </p>
                  </TableCell>
                  <TableCell className="text-sm">{b.vehicleLabel}</TableCell>
                  <TableCell>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-stone-800">
                      <CalendarClock className="h-3.5 w-3.5 text-red-700" />
                      {bookingDateLabel(b.date)} — ساعت {b.slot}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-400">
                      ثبت‌شده: {new Date(b.createdAt).toLocaleDateString("fa-IR")}
                    </p>
                  </TableCell>
                  <TableCell className="min-w-64 max-w-80">
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-stone-700">
                      {b.problem}
                    </p>
                  </TableCell>
                  <TableCell>
                    <BookingStatusBadge status={b.status} />
                    {b.intakeId && (
                      <p className="mt-1 text-[11px] text-sky-700">
                        پذیرش ساخته شد ✓
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      {b.status === "PENDING" && (
                        <Button
                          size="sm"
                          className="bg-red-600 hover:bg-red-700"
                          onClick={() => {
                            setConfirmTarget(b);
                            setConfirmMsg("");
                          }}
                          disabled={busy !== null}
                        >
                          {busy === b.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          تأیید
                        </Button>
                      )}
                      {["PENDING", "CONFIRMED"].includes(b.status) && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-red-300 text-red-700 hover:bg-red-50"
                            onClick={() => doConvert(b)}
                            disabled={busy !== null}
                          >
                            <ArrowLeftCircle className="h-4 w-4" />
                            تبدیل به پذیرش
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-red-200 text-red-600 hover:bg-red-50"
                            onClick={() => setRejectTarget(b)}
                            disabled={busy !== null}
                          >
                            <X className="h-4 w-4" />
                            رد
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* دیالوگ رد رزرو — دلیل الزامی است */}
      <Dialog open={!!rejectTarget} onOpenChange={(v) => !v && setRejectTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>رد رزرو</DialogTitle>
            <DialogDescription>
              رزرو {rejectTarget?.customerName ?? ""} برای{" "}
              {rejectTarget ? bookingDateLabel(rejectTarget.date) : ""} رد می‌شود؛ دلیل را برای مشتری بنویسید.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="مثلاً: در این روز ظرفیت کامل است؛ لطفاً روز دیگری رزرو کنید."
          />
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={doReject}
              disabled={busy !== null || !rejectReason.trim()}
            >
              {busy !== null && <Loader2 className="h-4 w-4 animate-spin" />}
              رد رزرو و ثبت دلیل
            </Button>
            <Button variant="outline" onClick={() => setRejectTarget(null)} disabled={busy !== null}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ تأیید رزرو — پیام اختیاری برای مشتری */}
      <Dialog open={!!confirmTarget} onOpenChange={(v) => !v && setConfirmTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>تأیید رزرو</DialogTitle>
            <DialogDescription>
              رزرو {confirmTarget?.customerName ?? ""} برای{" "}
              {confirmTarget ? bookingDateLabel(confirmTarget.date) : ""} تأیید می‌شود. می‌توانید برای مشتری پیام بگذارید.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            value={confirmMsg}
            onChange={(e) => setConfirmMsg(e.target.value)}
            placeholder="مثلاً: نوبت شما ثبت شد؛ ساعت ۱۰ حاضر باشید. (اختیاری)"
          />
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={doConfirm}
              disabled={busy !== null}
            >
              {busy !== null && <Loader2 className="h-4 w-4 animate-spin" />}
              تأیید رزرو
            </Button>
            <Button variant="outline" onClick={() => setConfirmTarget(null)} disabled={busy !== null}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
