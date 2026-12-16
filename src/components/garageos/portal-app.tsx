"use client";

// پورتال مشتریان: رزرو نوبت آنلاین، مشاهده وضعیت خودرو، قطعات و فاکتور و عکس‌ها

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Wrench,
  CalendarClock,
  CalendarPlus,
  Car,
  LogOut,
  Loader2,
  MapPin,
  Phone,
  Clock,
  XCircle,
  ReceiptText,
  Camera,
  Ban,
  Download,
  Headset,
  Share2,
  Send,
  Settings,
  MonitorSmartphone,
  ShieldCheck,
  KeyRound,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PhotoGallery } from "@/components/garageos/photo-manager";
import { PlateInput, IranPlate } from "@/components/garageos/plate";
import { LiquidTabBar } from "@/components/garageos/liquid-tabbar";
import {
  createBooking,
  cancelMyBooking,
  portalLogout,
  getInvoiceFileData,
  sendPortalSupportMessage,
} from "@/app/portal-actions";
import {
  listPortalSessions,
  revokePortalSessionAction,
  revokeMyOtherPortalSessions,
  portalChangePassword,
} from "@/app/portal-session-actions";
import {
  INTAKE_STATUS_LABELS,
  INTAKE_STATUS_COLORS,
  ITEM_TYPE_LABELS,
  invoiceStatus,
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_COLORS,
} from "@/lib/labels";
import { toJalaliDisplay, formatToman } from "@/lib/jalali";
import { bookingDateLabel } from "@/lib/schedule";
import { downloadBase64Pdf } from "@/components/garageos/shared";
import { InvoiceDocument } from "@/components/garageos/invoice-document";
import type {
  PortalData,
  PortalGarageDTO,
  PortalBookingDTO,
  PortalVehicleDTO,
  PortalIntakeDTO,
  SessionRowDTO,
} from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

const BOOKING_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "در انتظار تأیید تعمیرگاه", cls: "bg-red-100 text-red-800 border-red-200" },
  CONFIRMED: { label: "تأیید شد", cls: "bg-red-100 text-red-800 border-red-200" },
  CONVERTED: { label: "پذیرش انجام شد", cls: "bg-sky-100 text-sky-800 border-sky-200" },
  REJECTED: { label: "رد شد", cls: "bg-red-100 text-red-700 border-red-200" },
  CANCELLED: { label: "لغو شد", cls: "bg-stone-200 text-stone-600 border-stone-300" },
};

function StatusPill({ status, map }: { status: string; map: Record<string, { label: string; cls: string }> }) {
  const s = map[status];
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        s?.cls ?? "bg-stone-100 text-stone-700 border-stone-200"
      }`}
    >
      {s?.label ?? status}
    </span>
  );
}

export default function PortalApp({
  data,
  focusGarage,
}: {
  data: PortalData;
  /** تعمیرگاه فوکوس‌شده از لینک اختصاصی (/g/<slug>) — به‌صورت خودکار انتخاب می‌شود */
  focusGarage?: PortalGarageDTO | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<"book" | "my-bookings" | "vehicles" | "support" | "settings">("book");
  const [loggingOut, setLoggingOut] = useState(false);

  // تعمیرگاه فوکوس + بقیه تعمیرگاه‌های لیست عمومی (بدون تکرار)
  const garages: PortalGarageDTO[] = focusGarage
    ? [focusGarage, ...data.garages.filter((g) => g.id !== focusGarage.id)]
    : data.garages;

  async function handleLogout() {
    setLoggingOut(true);
    await portalLogout();
    window.location.assign("/");
  }

  const pendingCount = data.bookings.filter((b) => ["PENDING", "CONFIRMED"].includes(b.status)).length;

  // تب‌های پورتال — مشترک بین نوار بالای دسکتاپ و نوار پایین موبایل
  const unreadSupport = data.support.filter(
    (t) => t.messages.length > 0 && t.messages[t.messages.length - 1].sender === "garage"
  ).length;
  const tabs = [
    { key: "book", label: "رزرو نوبت", icon: CalendarPlus, badge: 0 },
    { key: "my-bookings", label: "رزروهای من", icon: CalendarClock, badge: pendingCount },
    { key: "vehicles", label: "خودروهای من", icon: Car, badge: 0 },
    { key: "support", label: "پشتیبانی", icon: Headset, badge: unreadSupport },
    { key: "settings", label: "تنظیمات", icon: Settings, badge: 0 },
  ] as const;

  return (
    <div dir="rtl" className="flex min-h-screen flex-col bg-stone-100">
      {/* سربرگ */}
      <header className="sticky top-0 z-40 border-b bg-white shadow-sm">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600">
              <Wrench className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-base font-extrabold text-stone-800">پورتال مشتریان MyGarage</p>
              <p className="text-xs text-stone-500">{data.account.fullName} عزیز، خوش آمدید</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            disabled={loggingOut}
            className="text-stone-500"
          >
            <LogOut className="h-4 w-4" />
            {loggingOut ? "در حال خروج..." : "خروج"}
          </Button>
        </div>
        {/* تب‌ها — در موبایل به‌جای این، نوار پایین «حباب مایع» نمایش داده می‌شود */}
        <div className="mx-auto hidden w-full max-w-5xl px-4 pb-3 md:block">
          <div className="grid grid-cols-4 gap-2">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`relative flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  tab === t.key
                    ? "bg-red-600 text-white shadow-md shadow-red-900/20"
                    : "border bg-white text-stone-600 hover:border-red-300 hover:text-red-700"
                }`}
              >
                <t.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.label.split(" ")[0]}</span>
                {t.badge > 0 && (
                  <span className="absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                    {t.badge.toLocaleString("fa-IR")}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* محتوا — در موبایل فاصله پایین برای نوار شناور */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 md:pb-6">
        {tab === "book" && (
          <BookingTab data={data} garages={garages} initialGarageId={focusGarage?.id ?? null} onDone={() => setTab("my-bookings")} />
        )}
        {tab === "my-bookings" && <MyBookingsTab bookings={data.bookings} />}
        {tab === "vehicles" && (
          <VehiclesTab
            vehicles={data.vehicles}
            garages={garages}
            branding={data.invoiceBranding}
            platformPhone={data.platformPhone}
          />
        )}
        {tab === "support" && <SupportTab data={data} />}
        {tab === "settings" && <SettingsTab data={data} />}
      </main>

      <footer className="mt-auto border-t bg-white py-3 text-center text-xs text-stone-400">
        MyGarage — پورتال مشتریان
      </footer>

      {/* نوار تب پایین موبایل — حباب مایع */}
      <LiquidTabBar
        tabs={tabs}
        active={tab}
        onChange={(k) => setTab(k as "book" | "my-bookings" | "vehicles" | "support" | "settings")}
      />
    </div>
  );
}

// ---------- تب رزرو نوبت (سه مرحله) ----------

function BookingTab({
  data,
  garages,
  initialGarageId,
  onDone,
}: {
  data: PortalData;
  garages: PortalGarageDTO[];
  initialGarageId: string | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  // مرحله ۱: تعمیرگاه — با لینک اختصاصی به‌صورت خودکار انتخاب می‌شود
  const [garageId, setGarageId] = useState<string | null>(initialGarageId);
  // مرحله ۲: زمان
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  // مرحله ۳: خودرو و مشکل
  const [vehicleId, setVehicleId] = useState<string>("NEW");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [plate, setPlate] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const garage = garages.find((g) => g.id === garageId) ?? null;
  const day = garage?.days.find((d) => d.iso === date) ?? null;
  const myVehicles = data.vehicles;

  function pickGarage(g: PortalGarageDTO) {
    setGarageId(g.id);
    setDate(null);
    setSlot(null);
  }

  async function submit() {
    if (!garage || !date || !slot) return;
    setBusy(true);
    const result = await createBooking({
      garageId: garage.id,
      date,
      slot,
      problem,
      vehicleId: vehicleId !== "NEW" ? vehicleId : null,
      vehicleMake: vehicleId === "NEW" ? make : undefined,
      vehicleModel: vehicleId === "NEW" ? model : undefined,
      vehiclePlate: vehicleId === "NEW" ? plate : undefined,
    });
    setBusy(false);
    setConfirmOpen(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setProblem("");
      setSlot(null);
      onDone();
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
      router.refresh();
    }
  }

  const canSubmit =
    !!garage && !!date && !!slot && problem.trim().length >= 5 &&
    (vehicleId !== "NEW" || (make.trim() && model.trim()));

  return (
    <div className="space-y-6">
      {/* مرحله ۱: انتخاب تعمیرگاه */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 font-bold text-stone-800">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">۱</span>
          انتخاب تعمیرگاه
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {garages.length === 0 && (
            <p className="rounded-xl border border-dashed p-6 text-sm text-stone-400 sm:col-span-2 lg:col-span-3">
              هنوز تعمیرگاه فعالی برای رزرو موجود نیست.
            </p>
          )}
          {garages.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => pickGarage(g)}
              className={`rounded-xl border p-4 text-right transition ${
                garageId === g.id
                  ? "border-red-500 bg-red-50 ring-2 ring-red-200"
                  : "bg-card hover:border-red-300"
              }`}
            >
              <p className="font-bold text-stone-800">{g.name}</p>
              {g.address && (
                <p className="mt-1 flex items-start gap-1 text-xs text-stone-500">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {g.address}
                </p>
              )}
              {g.phone && (
                <p dir="ltr" className="mt-1 flex items-center gap-1 text-right text-xs tabular-nums text-stone-500">
                  <Phone className="h-3.5 w-3.5" />
                  {g.phone}
                </p>
              )}
              <p className="mt-2 flex items-center gap-1 text-xs text-red-700">
                <Clock className="h-3.5 w-3.5" />
                ساعت کاری {g.workStart} تا {g.workEnd}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* مرحله ۲: انتخاب روز و ساعت */}
      {garage && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-bold text-stone-800">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">۲</span>
            انتخاب روز و ساعت آزاد
          </h2>
          <div className="custom-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {garage.days.map((d) => (
              <button
                key={d.iso}
                type="button"
                onClick={() => {
                  setDate(d.iso);
                  setSlot(null);
                }}
                className={`min-w-28 shrink-0 rounded-xl border p-3 text-center transition ${
                  date === d.iso
                    ? "border-red-500 bg-red-50 ring-2 ring-red-200"
                    : "bg-card hover:border-red-300"
                }`}
              >
                <p className="text-xs text-stone-500">{d.weekday}</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-stone-800">{d.jalali}</p>
                <p className="mt-1 text-[11px] text-red-700">{d.slots.length.toLocaleString("fa-IR")} نوبت آزاد</p>
              </button>
            ))}
          </div>

          {day && (
            <div className="mt-4 rounded-xl border bg-card p-4">
              <p className="mb-3 text-sm font-medium text-stone-700">
                نوبت‌های آزاد {bookingDateLabel(day.iso)}:
              </p>
              <div className="flex flex-wrap gap-2">
                {day.slots.length === 0 && (
                  <p className="text-sm text-stone-400">در این روز نوبت آزادی نیست.</p>
                )}
                {day.slots.map((s) => (
                  <button
                    key={s.time}
                    type="button"
                    onClick={() => setSlot(s.time)}
                    className={`rounded-lg border px-3.5 py-2 text-sm tabular-nums transition ${
                      slot === s.time
                        ? "border-red-600 bg-red-600 text-white"
                        : "bg-white text-stone-700 hover:border-red-400"
                    }`}
                  >
                    {s.time}
                    <span className={`ms-1.5 text-[10px] ${slot === s.time ? "text-red-100" : "text-stone-400"}`}>
                      ({s.free.toLocaleString("fa-IR")} ظرفیت)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* مرحله ۳: خودرو و شرح مشکل */}
      {garage && date && slot && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-bold text-stone-800">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">۳</span>
            خودرو و شرح مشکل
          </h2>
          <div className="space-y-4 rounded-xl border bg-card p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-stone-700">خودرو</label>
                <Select value={vehicleId} onValueChange={setVehicleId}>
                  <SelectTrigger dir="rtl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="NEW">خودروی جدید (ثبت مشخصات)</SelectItem>
                    {myVehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.make} {v.model} {v.plate ? `— ${v.plate}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {vehicleId === "NEW" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-stone-700">سازنده *</label>
                    <Input value={make} onChange={(e) => setMake(e.target.value)} placeholder="مثلاً رنو" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-stone-700">مدل *</label>
                    <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="مثلاً ال۹۰" />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-sm font-medium text-stone-700">پلاک (اختیاری)</label>
                    <PlateInput value={plate} onChange={setPlate} optional />
                  </div>
                </>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-stone-700">مشکلات خودرو را شرح دهید *</label>
              <Textarea
                rows={3}
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                placeholder="مثلاً صدای تق‌تق از جلوی خودرو می‌آید و فرمان در سرعت بالا می‌لرزد..."
              />
            </div>
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-800">
              نوبت انتخابی: <b>{bookingDateLabel(date)}</b> — ساعت <b>{slot}</b> در <b>{garage.name}</b>
            </div>
            <Button
              className="w-full bg-red-600 hover:bg-red-700"
              disabled={!canSubmit || busy}
              onClick={() => setConfirmOpen(true)}
            >
              <CalendarPlus className="h-4 w-4" />
              ثبت نوبت
            </Button>
          </div>
        </section>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>ثبت نهایی نوبت</DialogTitle>
            <DialogDescription>
              نوبت {date ? bookingDateLabel(date) : ""} ساعت {slot} برای {garage?.name} ثبت شود؟ پس از بررسی، تعمیرگاه نوبت شما را تأیید می‌کند.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              بله، ثبت شود
            </Button>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={busy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- تب رزروهای من ----------

function MyBookingsTab({ bookings }: { bookings: PortalBookingDTO[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PortalBookingDTO | null>(null);

  async function doCancel() {
    if (!cancelTarget) return;
    setBusy(cancelTarget.id);
    const result = await cancelMyBooking(cancelTarget.id);
    setBusy(null);
    setCancelTarget(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-bold text-stone-800">رزروهای من</h2>
      {bookings.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-stone-400">
          هنوز نوبتی رزرو نکرده‌اید. از تب «رزرو نوبت» شروع کنید.
        </p>
      )}
      {bookings.map((b) => (
        <div key={b.id} className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-2 font-bold text-stone-800">
                <CalendarClock className="h-4 w-4 text-red-700" />
                {bookingDateLabel(b.date)} — ساعت {b.slot}
              </p>
              <p className="mt-1 text-sm text-stone-600">{b.garageName}</p>
            </div>
            <StatusPill status={b.status} map={BOOKING_STATUS} />
          </div>
          <p className="mt-2 rounded-lg bg-stone-50 p-3 text-sm text-stone-700">
            <b>خودرو:</b> {b.vehicleLabel || "—"}
            <br />
            <b>مشکل:</b> {b.problem}
          </p>
          {b.status === "CONFIRMED" && b.garageReply && (
            <p className="mt-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              <b>پیام تعمیرگاه:</b> {b.garageReply}
            </p>
          )}
          {b.status === "REJECTED" && b.rejectReason && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <b>دلیل رد شدن:</b> {b.rejectReason}
            </p>
          )}
          {b.status === "CONVERTED" && (
            <p className="mt-2 text-xs text-sky-700">
              این نوبت به پذیرش تبدیل شده است — وضعیت تعمیر را در تب «خودروهای من» دنبال کنید.
            </p>
          )}
          {["PENDING", "CONFIRMED"].includes(b.status) && (
            <div className="mt-3 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                className="border-red-200 text-red-600 hover:bg-red-50"
                onClick={() => setCancelTarget(b)}
                disabled={busy !== null}
              >
                <Ban className="h-4 w-4" />
                لغو نوبت
              </Button>
            </div>
          )}
        </div>
      ))}

      <Dialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle>لغو نوبت</DialogTitle>
            <DialogDescription>
              نوبت {cancelTarget ? bookingDateLabel(cancelTarget.date) : ""} ساعت {cancelTarget?.slot} لغو شود؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={doCancel} disabled={busy !== null}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              بله، لغو شود
            </Button>
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={busy !== null}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- تب خودروهای من ----------

function VehiclesTab({
  vehicles,
  garages,
  branding,
  platformPhone,
}: {
  vehicles: PortalVehicleDTO[];
  garages: PortalGarageDTO[];
  branding: boolean;
  platformPhone: string;
}) {
  const [openId, setOpenId] = useState<string | null>(vehicles[0]?.id ?? null);

  return (
    <div className="space-y-4">
      <h2 className="font-bold text-stone-800">خودروهای من</h2>
      {vehicles.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-stone-400">
          هنوز خودرویی برای حساب شما ثبت نشده است. با رزرو اولین نوبت، خودروی شما ثبت می‌شود.
        </p>
      )}
      {vehicles.map((v) => (
        <VehicleCard
          key={v.id}
          vehicle={v}
          open={openId === v.id}
          onToggle={() => setOpenId(openId === v.id ? null : v.id)}
          garage={garages.find((g) => g.id === v.garageId) ?? null}
          branding={branding}
          platformPhone={platformPhone}
        />
      ))}
    </div>
  );
}

function VehicleCard({
  vehicle,
  open,
  onToggle,
  garage,
  branding,
  platformPhone,
}: {
  vehicle: PortalVehicleDTO;
  open: boolean;
  onToggle: () => void;
  garage: PortalGarageDTO | null;
  branding: boolean;
  platformPhone: string;
}) {
  const openIntakes = vehicle.intakes.filter((i) => i.status !== "DELIVERED").length;
  const latest = vehicle.intakes[0];

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <button type="button" onClick={onToggle} className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-right hover:bg-stone-50">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-700">
            <Car className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold text-stone-800">
              {vehicle.make} {vehicle.model} {vehicle.trim ? `— ${vehicle.trim}` : ""}
            </p>
            <p className="mt-1 flex items-center gap-2 text-xs text-stone-500">
              {vehicle.plate ? (
                <IranPlate value={vehicle.plate} size="sm" />
              ) : (
                <span>بدون پلاک</span>
              )}
              <span>• {vehicle.garageName}</span>
              {vehicle.year ? <span>• سال {vehicle.year.toLocaleString("fa-IR")}</span> : ""}
              {vehicle.mileage ? <span>• {vehicle.mileage.toLocaleString("fa-IR")} کیلومتر</span> : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {openIntakes > 0 && (
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
              {openIntakes.toLocaleString("fa-IR")} پذیرش باز
            </span>
          )}
          {latest && <StatusPill status={latest.status} map={INTAKE_STATUS_MAP} />}
        </div>
      </button>
      {open && (
        <div className="border-t bg-stone-50 p-4">
          {vehicle.intakes.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">هنوز پذیرشی برای این خودرو ثبت نشده است.</p>
          ) : (
            <div className="space-y-4">
              {vehicle.intakes.map((intake) => (
                <PortalIntakeCard
                  key={intake.id}
                  intake={intake}
                  garage={garage}
                  branding={branding}
                  platformPhone={platformPhone}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const INTAKE_STATUS_MAP: Record<string, { label: string; cls: string }> = Object.fromEntries(
  Object.entries(INTAKE_STATUS_LABELS).map(([k, label]) => [
    k,
    { label, cls: INTAKE_STATUS_COLORS[k] ?? "bg-stone-100 text-stone-700 border-stone-200" },
  ])
);

function PortalIntakeCard({
  intake,
  garage,
  branding,
  platformPhone,
}: {
  intake: PortalIntakeDTO;
  garage: PortalGarageDTO | null;
  branding: boolean;
  platformPhone: string;
}) {
  const { toast } = useToast();
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const itemsTotal = intake.items.reduce((s, it) => s + it.totalPrice, 0);
  const payable = Math.max(itemsTotal - intake.discount, 0);
  const remaining = Math.max(payable - intake.paidAmount, 0);
  const invStatus = invoiceStatus(payable, intake.paidAmount);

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

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-800">
          پذیرش {toJalaliDisplay(intake.receivedAt.slice(0, 10))} — {intake.garageName}
        </p>
        <StatusPill status={intake.status} map={INTAKE_STATUS_MAP} />
      </div>

      {intake.problemDesc && (
        <p className="mt-2 text-sm text-stone-600">
          <b>شرح مشکل:</b> {intake.problemDesc}
        </p>
      )}
      {intake.diagnosis && (
        <p className="mt-1 text-sm text-stone-600">
          <b>نتیجه بررسی تعمیرگاه:</b> {intake.diagnosis}
        </p>
      )}

      {/* کیلومتر ورود و خروج خودرو */}
      {(intake.mileageIn != null || intake.mileageOut != null) && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className={`rounded-lg border px-3 py-2 ${intake.mileageIn != null ? "border-red-200 bg-red-50/60" : "border-stone-200 bg-stone-50"}`}>
            <p className="text-[11px] text-stone-500">کیلومتر ورود</p>
            <p className="text-sm font-bold tabular-nums text-stone-800">
              {intake.mileageIn != null ? `${intake.mileageIn.toLocaleString("fa-IR")} کیلومتر` : "—"}
            </p>
          </div>
          <div className={`rounded-lg border px-3 py-2 ${intake.mileageOut != null ? "border-red-200 bg-red-50/60" : "border-stone-200 bg-stone-50"}`}>
            <p className="text-[11px] text-stone-500">کیلومتر خروج</p>
            <p className="text-sm font-bold tabular-nums text-stone-800">
              {intake.mileageOut != null ? `${intake.mileageOut.toLocaleString("fa-IR")} کیلومتر` : "—"}
            </p>
          </div>
        </div>
      )}

      {/* قطعات و قیمت‌ها */}
      <div className="mt-3 overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-stone-50 text-xs text-stone-500">
              <th className="px-3 py-2 text-right font-medium">قطعه / خدمت</th>
              <th className="px-3 py-2 text-center font-medium">تعداد</th>
              <th className="px-3 py-2 text-left font-medium">قیمت</th>
            </tr>
          </thead>
          <tbody>
            {intake.items.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-3 text-center text-stone-400">
                  هنوز قطعه یا خدمتی ثبت نشده است.
                </td>
              </tr>
            )}
            {intake.items.map((it) => (
              <tr key={it.id} className="border-t">
                <td className="px-3 py-2">
                  <span
                    className={`me-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      it.itemType === "PART" ? "bg-orange-100 text-orange-800" : "bg-teal-100 text-teal-800"
                    }`}
                  >
                    {ITEM_TYPE_LABELS[it.itemType] ?? it.itemType}
                  </span>
                  {it.title}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">{it.quantity.toLocaleString("fa-IR")}</td>
                <td className="px-3 py-2 text-left tabular-nums">{formatToman(it.totalPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* فاکتور خلاصه */}
      <div className="mt-3 rounded-lg border border-red-100 bg-red-50/60 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-red-900">
          <ReceiptText className="h-4 w-4" />
          فاکتور
          <span className={`rounded-full border px-2 py-0.5 text-[10px] ${INVOICE_STATUS_COLORS[invStatus]}`}>
            {INVOICE_STATUS_LABELS[invStatus]}
          </span>
        </p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <p className="text-stone-600">جمع اقلام: <b className="tabular-nums">{formatToman(itemsTotal)}</b></p>
          <p className="text-stone-600">تخفیف: <b className="tabular-nums">{formatToman(intake.discount)}</b></p>
          <p className="text-stone-800">قابل پرداخت: <b className="tabular-nums">{formatToman(payable)}</b></p>
          <p className={remaining > 0 ? "text-red-700" : "text-red-800"}>
            مانده: <b className="tabular-nums">{formatToman(remaining)}</b>
          </p>
        </div>
        {intake.invoiceNotes && <p className="mt-2 text-[11px] text-stone-500">توضیحات: {intake.invoiceNotes}</p>}
        {/* فاکتور رسمی سایت — در صورت اشتراک‌گذاری توسط تعمیرگاه */}
        {intake.shareInvoice && (
          <Button
            variant="outline"
            size="sm"
            className="mt-3 border-red-300 text-red-800 hover:bg-red-100"
            onClick={() => setInvoiceOpen(true)}
          >
            <Share2 className="h-3.5 w-3.5" />
            مشاهده و چاپ فاکتور رسمی
          </Button>
        )}
        {intake.invoiceFiles.length > 0 && (
          <div className="mt-3 border-t border-red-100 pt-2">
            <p className="mb-2 text-[11px] font-bold text-red-900">فایل‌های فاکتور:</p>
            <ul className="space-y-1.5">
              {intake.invoiceFiles.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-stone-700" title={f.fileName}>
                    {f.fileName}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 border-red-300 px-2 text-xs text-red-800 hover:bg-red-100"
                    onClick={() => downloadFile(f.id, f.fileName)}
                    disabled={downloadingFileId !== null}
                  >
                    {downloadingFileId === f.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    دانلود PDF
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* عکس‌ها */}
      <div className="mt-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-stone-700">
          <Camera className="h-4 w-4 text-red-700" />
          عکس‌های خودرو ({intake.photos.length.toLocaleString("fa-IR")})
        </p>
        {intake.photos.length === 0 ? (
          <p className="text-xs text-stone-400">هنوز عکسی ثبت نشده است.</p>
        ) : (
          <PhotoGallery photos={intake.photos} />
        )}
      </div>

      {/* فاکتور رسمی سایت */}
      <Dialog open={invoiceOpen} onOpenChange={setInvoiceOpen}>
        <DialogContent dir="rtl" className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>فاکتور رسمی — {intake.garageName}</DialogTitle>
            <DialogDescription>این فاکتور را می‌توانید چاپ یا ذخیره کنید.</DialogDescription>
          </DialogHeader>
          <InvoiceDocument
            garage={garage ?? { name: intake.garageName }}
            intake={{
              number: intake.id.slice(-8).toUpperCase(),
              receivedAt: intake.receivedAt,
              customerName: intake.customerName,
              customerPhone: intake.customerPhone,
              vehicleLabel: intake.vehicleLabel,
              mileageIn: intake.mileageIn,
              mileageOut: intake.mileageOut,
              items: intake.items,
              discount: intake.discount,
              paidAmount: intake.paidAmount,
              invoiceNotes: intake.invoiceNotes,
            }}
            footer={garage?.invoiceFooter ?? null}
            branding={branding}
            platformPhone={platformPhone}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- تب پشتیبانی: گفت‌وگوی مشتری با تعمیرگاه ----------

function SupportTab({ data }: { data: PortalData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [activeId, setActiveId] = useState<string | null>(data.support[0]?.id ?? null);
  const [body, setBody] = useState("");
  const [newGarageId, setNewGarageId] = useState<string>("");
  const [busy, setBusy] = useState(false);

  // تازه‌سازی خودکار هر ۶ ثانیه — پاسخ تعمیرگاه نزدیک به لحظه‌ای دیده می‌شود
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 6000);
    return () => clearInterval(t);
  }, [router]);

  const active = data.support.find((t) => t.id === activeId) ?? data.support[0] ?? null;

  // تعمیرگاه‌های قابل گفت‌وگو: تعمیرگاه‌های رزرو/خودروهای من + لیست عمومی
  const garageOptions = (() => {
    const map = new Map<string, string>();
    for (const v of data.vehicles) map.set(v.garageId, v.garageName);
    for (const b of data.bookings) map.set(b.garageId, b.garageName);
    for (const g of data.garages) map.set(g.id, g.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  })();

  async function send(garageId: string, text: string) {
    if (!text.trim()) return;
    setBusy(true);
    const result = await sendPortalSupportMessage({ garageId, body: text });
    setBusy(false);
    if (result.ok) {
      setBody("");
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-bold text-stone-800">پشتیبانی</h2>

      {/* گفت‌وگوهای موجود */}
      {data.support.length > 0 && (
        <div className="custom-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {data.support.map((t) => {
            const unread = t.messages.length > 0 && t.messages[t.messages.length - 1].sender === "garage";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveId(t.id)}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm transition ${
                  active?.id === t.id
                    ? "border-red-300 bg-red-600 text-white"
                    : "bg-white text-stone-700 hover:border-red-300"
                }`}
              >
                {t.garageName}
                {unread && <span className={`h-2 w-2 rounded-full ${active?.id === t.id ? "bg-white" : "bg-red-600"}`} />}
              </button>
            );
          })}
        </div>
      )}

      {active ? (
        <div className="rounded-xl border bg-card shadow-sm">
          {/* اطلاعات پشتیبانی تعمیرگاه */}
          {(active.supportPhone || active.supportText || active.garagePhone) && (
            <div className="border-b bg-red-50/60 px-4 py-3">
              <p className="flex items-center gap-2 text-xs font-bold text-red-900">
                <Headset className="h-3.5 w-3.5" />
                پشتیبانی {active.garageName}
              </p>
              {active.supportText && (
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-red-900">{active.supportText}</p>
              )}
              {(active.supportPhone || active.garagePhone) && (
                <p dir="ltr" className="mt-1 text-right text-xs font-bold tabular-nums text-red-900">
                  {active.supportPhone || active.garagePhone}
                </p>
              )}
            </div>
          )}
          {/* حباب‌های گفت‌وگو */}
          <div className="custom-scrollbar max-h-96 space-y-3 overflow-y-auto p-4">
            {active.messages.map((m) => {
              const mine = m.sender === "portal";
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                      mine
                        ? "rounded-bl-sm bg-red-600 text-white"
                        : "rounded-br-sm border bg-white text-stone-800"
                    }`}
                  >
                    <p className={`mb-1 text-[10px] ${mine ? "text-red-100" : "text-stone-400"}`}>
                      {mine ? "شما" : "تعمیرگاه"} —{" "}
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
            {active.messages.length === 0 && (
              <p className="py-6 text-center text-sm text-stone-400">هنوز پیامی نیست — اولین پیام را بنویسید.</p>
            )}
          </div>
          <div className="space-y-2 border-t p-4">
            <Textarea
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={`پیام خود را برای ${active.garageName} بنویسید...`}
            />
            <Button
              size="sm"
              className="bg-red-600 hover:bg-red-700"
              onClick={() => send(active.garageId, body)}
              disabled={busy || !body.trim()}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              ارسال پیام
            </Button>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-stone-400">
          هنوز گفت‌وگویی ندارید — تعمیرگاه را انتخاب کنید و سؤال‌تان را بپرسید.
        </p>
      )}

      {/* شروع گفت‌وگوی جدید */}
      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <p className="mb-3 text-sm font-bold text-stone-800">گفت‌وگو با تعمیرگاه دیگر</p>
        <div className="space-y-2">
          <Select value={newGarageId} onValueChange={setNewGarageId} dir="rtl">
            <SelectTrigger dir="rtl">
              <SelectValue placeholder="انتخاب تعمیرگاه..." />
            </SelectTrigger>
            <SelectContent dir="rtl">
              {garageOptions.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea
            rows={2}
            value={newGarageId === (active?.garageId ?? "") ? body : body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="متن پیام..."
          />
          <Button
            size="sm"
            variant="outline"
            className="border-red-300 text-red-700 hover:bg-red-50"
            onClick={() => newGarageId && send(newGarageId, body)}
            disabled={busy || !newGarageId || !body.trim()}
          >
            <Send className="h-4 w-4" />
            ارسال
          </Button>
        </div>
      </div>
    </div>
  );
}


// ---------- تب تنظیمات پورتال — پروفایل، رمز و نشست‌ها (ارتقای ۸) ----------

const PORTAL_SESSION_STATUS: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "فعال", cls: "bg-emerald-100 text-emerald-700" },
  REVOKED: { label: "خروج‌داده‌شده", cls: "bg-stone-200 text-stone-600" },
  EXPIRED: { label: "منقضی", cls: "bg-amber-100 text-amber-800" },
};

function SettingsTab({ data }: { data: PortalData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = useState<SessionRowDTO[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<SessionRowDTO | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  // فرم تغییر رمز
  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newPass2, setNewPass2] = useState("");

  async function load() {
    setLoading(true);
    const result = await listPortalSessions();
    setLoading(false);
    if (result.ok && result.sessions) {
      setRows(result.sessions);
    } else {
      setRows([]);
      if (result.message) toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(key: string, fn: () => Promise<{ ok: boolean; message?: string }>): Promise<boolean> {
    setBusy(key);
    const result = await fn();
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      await load();
      router.refresh();
      return true;
    }
    toast({ title: "خطا", description: result.message, variant: "destructive" });
    return false;
  }

  async function submitPassword() {
    if (newPass !== newPass2) {
      toast({ title: "خطا", description: "تکرار رمز جدید با خودش یکسان نیست.", variant: "destructive" });
      return;
    }
    const okDone = await run("pass", () =>
      portalChangePassword({ currentPassword: curPass, newPassword: newPass })
    );
    if (okDone) {
      setCurPass("");
      setNewPass("");
      setNewPass2("");
    }
  }

  const activeCount = (rows ?? []).filter((r) => r.status === "ACTIVE").length;
  const passReady = curPass.length >= 1 && newPass.length >= 6 && newPass === newPass2;

  return (
    <div className="space-y-4">
      {/* پروفایل */}
      <div className="rounded-xl border bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3 border-b pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-700">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-stone-800">{data.account.fullName}</h2>
            <p dir="ltr" className="text-left text-xs text-stone-500">{data.account.phone}</p>
          </div>
        </div>
        <p className="pt-4 text-xs leading-5 text-stone-500">
          این صفحه حساب شخصی شما در پورتال مشتریان است. شماره موبایل، شناسهٔ ورود شماست و برای
          تغییر آن باید با پشتیبانی تعمیرگاه تماس بگیرید.
        </p>
      </div>

      {/* تغییر رمز */}
      <div className="rounded-xl border bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3 border-b pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-700">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-stone-800">تغییر رمز عبور</h2>
            <p className="text-xs text-stone-500">با عوض‌کردن رمز، نشست دستگاه‌های دیگر بسته می‌شود</p>
          </div>
        </div>
        <div className="grid gap-3 pt-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-stone-500">رمز فعلی</label>
            <Input dir="ltr" className="text-left" type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-stone-500">رمز جدید (حداقل ۶ کاراکتر)</label>
            <Input dir="ltr" className="text-left" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-stone-500">تکرار رمز جدید</label>
            <Input dir="ltr" className="text-left" type="password" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} />
          </div>
        </div>
        <Button
          className="mt-4 bg-red-600 hover:bg-red-700"
          disabled={!passReady || busy !== null}
          onClick={submitPassword}
        >
          {busy === "pass" && <Loader2 className="h-4 w-4 animate-spin" />}
          ذخیره رمز جدید
        </Button>
      </div>

      {/* نشست‌ها و امنیت */}
      <div className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-stone-800">نشست‌ها و امنیت ورود</h2>
              <p className="text-xs text-stone-500">
                دستگاه‌های واردشده به حساب شما — {activeCount.toLocaleString("fa-IR")} نشست فعال
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={() => setConfirmOthers(true)} disabled={busy !== null}>
            <LogOut className="h-4 w-4" />
            خروج از دستگاه‌های دیگر من
          </Button>
        </div>
        <div className="p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-stone-50 text-right text-xs text-stone-500">
                  <th className="px-3 py-2 font-medium">دستگاه</th>
                  <th className="px-3 py-2 font-medium">آی‌پی</th>
                  <th className="px-3 py-2 font-medium">زمان ورود</th>
                  <th className="px-3 py-2 font-medium">آخرین فعالیت</th>
                  <th className="px-3 py-2 font-medium">وضعیت</th>
                  <th className="px-3 py-2 text-left font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-stone-400" />
                    </td>
                  </tr>
                )}
                {!loading && rows !== null && rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-stone-400">
                      هنوز نشستی ثبت نشده است.
                    </td>
                  </tr>
                )}
                {!loading &&
                  (rows ?? []).map((r) => {
                    const st = PORTAL_SESSION_STATUS[r.status] ?? PORTAL_SESSION_STATUS.REVOKED;
                    return (
                      <tr key={r.id} className="border-b last:border-0">
                        <td className="px-3 py-3">
                          <p className="flex items-center gap-1.5 text-stone-700">
                            <MonitorSmartphone className="h-3.5 w-3.5 text-stone-400" />
                            {r.deviceLabel ?? "دستگاه ناشناس"}
                          </p>
                          {r.isCurrent && (
                            <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                              این دستگاه
                            </span>
                          )}
                        </td>
                        <td dir="ltr" className="px-3 py-3 text-left font-mono text-xs text-stone-500">
                          {r.ip ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-xs text-stone-600">{toJalaliDisplay(r.createdAt.slice(0, 10))}</td>
                        <td className="px-3 py-3 text-xs text-stone-600">{toJalaliDisplay(r.lastSeenAt.slice(0, 10))}</td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                        </td>
                        <td className="px-3 py-3 text-left">
                          {r.status === "ACTIVE" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-red-200 text-red-600 hover:bg-red-50"
                              onClick={() => setRevokeTarget(r)}
                              disabled={busy !== null}
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              {r.isCurrent ? "خروج از همین دستگاه" : "خروج از راه دور"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-5 text-stone-500">
            هر ورود با دستگاه، مرورگر، آی‌پی و زمان ثبت می‌شود و نشستِ ۹۰ روز بی‌فعالیت خودکار
            منقضی می‌شود. اگر گوشی یا رایانه‌ای را گم کردید، از همین‌جا آن را از حساب خارج کنید.
          </p>
        </div>
      </div>

      {/* تأیید بستن نشست */}
      <Dialog open={revokeTarget !== null} onOpenChange={(v) => !v && setRevokeTarget(null)}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{revokeTarget?.isCurrent ? "خروج از همین دستگاه" : "خروج از راه دور"}</DialogTitle>
            <DialogDescription>
              {revokeTarget
                ? `نشست «${revokeTarget.deviceLabel ?? "دستگاه ناشناس"}» بسته شود؟` +
                  (revokeTarget.isCurrent ? " خودتان هم از پورتال خارج می‌شوید." : "")
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              disabled={busy !== null}
              onClick={async () => {
                const target = revokeTarget;
                setRevokeTarget(null);
                if (target) await run("revoke-" + target.id, () => revokePortalSessionAction(target.id));
              }}
            >
              بستن نشست
            </Button>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* تأیید خروج از بقیه دستگاه‌ها */}
      <Dialog open={confirmOthers} onOpenChange={(v) => !v && setConfirmOthers(false)}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>خروج از دستگاه‌های دیگر</DialogTitle>
            <DialogDescription>
              همهٔ نشست‌های فعال شما روی دستگاه‌های دیگر بسته می‌شود و باید در آن‌ها دوباره وارد
              شوید. ادامه می‌دهید؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              disabled={busy !== null}
              onClick={async () => {
                setConfirmOthers(false);
                await run("revoke-others", () => revokeMyOtherPortalSessions());
              }}
            >
              بستن نشست‌های دیگر
            </Button>
            <Button variant="outline" onClick={() => setConfirmOthers(false)}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
