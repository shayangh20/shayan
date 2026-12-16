"use client";

// تنظیمات تعمیرگاه: پروفایل، لوگو، فاکتور، پشتیبانی، کارمندان و مشتریان پورتال

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Image as ImageIcon,
  FileText,
  Headset,
  Users,
  UserPlus,
  Trash2,
  KeyRound,
  Loader2,
  Upload,
  ShieldCheck,
  MonitorSmartphone,
  LogOut,
  RefreshCw,
  ClipboardCopy,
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
import { Field, ConfirmDialog, JalaliText } from "@/components/garageos/shared";
import {
  saveGarageProfile,
  saveGarageLogo,
  saveGarageInvoiceSettings,
  saveGarageSupportInfo,
  createGarageStaffUser,
  deleteGarageStaffUser,
  resetGarageStaffPassword,
  getSyncKeyInfo,
  regenerateSyncKey,
} from "@/app/actions";
import {
  listGarageSessions,
  revokeSessionAction,
  revokeMyOtherSessions,
  revokeAllGarageSessions,
} from "@/app/session-actions";
import type { SessionRowDTO } from "@/lib/types";
import type { GarageData } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

function SectionCard({
  icon,
  title,
  desc,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700">
          {icon}
        </div>
        <div>
          <h2 className="font-bold text-stone-800">{title}</h2>
          <p className="text-xs text-stone-500">{desc}</p>
        </div>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

/** کوچک‌سازی تصویر لوگو در مرورگر (حداکثر ۴۰۰ پیکسل) و تبدیل به dataURL */
function resizeImage(file: File, maxSide = 400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("canvas"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/png"));
      };
      img.onerror = () => reject(new Error("image"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

export function GarageSettingsView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const s = data.settings;

  // پروفایل
  const [name, setName] = useState(data.garage.name);
  const [ownerName, setOwnerName] = useState(data.garage.ownerName ?? "");
  const [phone, setPhone] = useState(data.garage.phone ?? "");
  const [address, setAddress] = useState(data.garage.address ?? "");
  const [busy, setBusy] = useState<string | null>(null);

  // لوگو
  const logoSrc = s.logoData && s.logoMime ? `data:${s.logoMime};base64,${s.logoData}` : null;
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // فاکتور و پشتیبانی
  const [invoiceFooter, setInvoiceFooter] = useState(s.invoiceFooter ?? "");
  const [supportPhone, setSupportPhone] = useState(s.supportPhone ?? "");
  const [supportText, setSupportText] = useState(s.supportText ?? "");

  // کارمندان
  const [staffDialogOpen, setStaffDialogOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({ fullName: "", username: "", password: "" });
  const [passTarget, setPassTarget] = useState<{ id: string; fullName: string } | null>(null);
  const [newPass, setNewPass] = useState("");
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<{ id: string; fullName: string } | null>(null);

  // مشتریان پورتال این تعمیرگاه (از روی رزروها)
  const portalCustomers = (() => {
    const map = new Map<string, { name: string; phone: string; count: number }>();
    for (const b of data.bookings) {
      const cur = map.get(b.customerPhone) ?? { name: b.customerName, phone: b.customerPhone, count: 0 };
      cur.count += 1;
      map.set(b.customerPhone, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  })();

  async function run(key: string, fn: () => Promise<{ ok: boolean; message?: string }>) {
    setBusy(key);
    const result = await fn();
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
    return result.ok;
  }

  async function handleLogoFile(file: File | undefined | null) {
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      await run("logo", () => saveGarageLogo({ dataUrl }));
    } catch {
      toast({ title: "خطا", description: "خواندن تصویر ناموفق بود.", variant: "destructive" });
    }
    if (logoInputRef.current) logoInputRef.current.value = "";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-800">تنظیمات تعمیرگاه</h1>
        <p className="mt-1 text-sm text-stone-500">
          پروفایل، لوگوی فاکتور، اطلاعات پشتیبانی و حساب‌های کاربری تعمیرگاه شما
        </p>
      </div>

      {/* پروفایل */}
      <SectionCard icon={<Building2 className="h-4 w-4" />} title="پروفایل تعمیرگاه" desc="نام و اطلاعات تماس که در فاکتور و صفحه عمومی نمایش داده می‌شود">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="نام تعمیرگاه *">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="نام مالک">
            <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
          </Field>
          <Field label="تلفن">
            <Input dir="ltr" className="text-left tabular-nums" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="نشانی">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </div>
        <Button
          className="mt-4 bg-red-600 hover:bg-red-700"
          disabled={busy !== null}
          onClick={() => run("profile", () => saveGarageProfile({ name, ownerName, phone, address }))}
        >
          {busy === "profile" && <Loader2 className="h-4 w-4 animate-spin" />}
          ذخیره پروفایل
        </Button>
      </SectionCard>

      {/* همگام‌سازی نسخهٔ ویندوزی (ارتقای ۱۰) */}
      <SyncKeyCard />

      {/* لوگو */}
      <SectionCard icon={<ImageIcon className="h-4 w-4" />} title="لوگوی تعمیرگاه" desc="روی فاکتورها و صفحه عمومی نمایش داده می‌شود — تصویر مربعی پیشنهاد می‌شود">
        <div className="flex flex-wrap items-center gap-4">
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt="لوگو" className="h-20 w-20 rounded-lg border bg-white object-contain" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed text-stone-300">
              <ImageIcon className="h-8 w-8" />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => logoInputRef.current?.click()}
              disabled={busy !== null}
            >
              <Upload className="h-4 w-4" />
              {logoSrc ? "تغییر لوگو" : "انتخاب لوگو"}
            </Button>
            {logoSrc && (
              <Button
                variant="outline"
                className="border-red-200 text-red-600 hover:bg-red-50"
                disabled={busy !== null}
                onClick={() => run("logo-del", () => saveGarageLogo({ dataUrl: "" }))}
              >
                <Trash2 className="h-4 w-4" />
                حذف لوگو
              </Button>
            )}
          </div>
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => handleLogoFile(e.target.files?.[0])}
          />
        </div>
      </SectionCard>

      {/* فاکتور */}
      <SectionCard icon={<FileText className="h-4 w-4" />} title="تنظیمات فاکتور" desc="متن پایین فاکتور — مثلاً شرایط گارانتی یا شماره حساب">
        <Field label="متن پایین فاکتور">
          <Textarea
            rows={3}
            value={invoiceFooter}
            onChange={(e) => setInvoiceFooter(e.target.value)}
            placeholder="مثلاً: گارانتی خدمات ۳ ماه است — تسویه کامل هنگام تحویل خودرو"
          />
        </Field>
        <Button
          className="mt-3 bg-red-600 hover:bg-red-700"
          disabled={busy !== null}
          onClick={() => run("invoice", () => saveGarageInvoiceSettings({ invoiceFooter }))}
        >
          {busy === "invoice" && <Loader2 className="h-4 w-4 animate-spin" />}
          ذخیره متن فاکتور
        </Button>
      </SectionCard>

      {/* پشتیبانی برای مشتریان */}
      <SectionCard icon={<Headset className="h-4 w-4" />} title="پشتیبانی مشتریان" desc="این اطلاعات در بخش پشتیبانی پورتال مشتری نمایش داده می‌شود">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="شماره تماس پشتیبانی">
            <Input
              dir="ltr"
              className="text-left tabular-nums"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              placeholder="02112345678 یا 09121234567"
            />
          </Field>
          <Field label="متن دلخواه پشتیبانی">
            <Textarea
              rows={3}
              value={supportText}
              onChange={(e) => setSupportText(e.target.value)}
              placeholder="مثلاً: ساعت پاسخگویی ۹ تا ۱۸ — برای اورژانس تماس بگیرید"
            />
          </Field>
        </div>
        <Button
          className="mt-3 bg-red-600 hover:bg-red-700"
          disabled={busy !== null}
          onClick={() => run("support", () => saveGarageSupportInfo({ supportPhone, supportText }))}
        >
          {busy === "support" && <Loader2 className="h-4 w-4 animate-spin" />}
          ذخیره اطلاعات پشتیبانی
        </Button>
      </SectionCard>

      {/* کارمندان */}
      <SectionCard icon={<Users className="h-4 w-4" />} title="حساب‌های کاربری تعمیرگاه" desc="مدیر و کارمندانِ دارای دسترسی به پنل">
        <div className="space-y-2">
          {data.staff.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50/60 px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-stone-800">{u.fullName}</p>
                <p dir="ltr" className="text-right text-xs text-stone-500">
                  {u.username} — {u.role === "GARAGE_ADMIN" ? "مدیر تعمیرگاه" : "کارمند"}
                </p>
              </div>
              {u.role === "STAFF" && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPassTarget({ id: u.id, fullName: u.fullName });
                      setNewPass("");
                    }}
                    disabled={busy !== null}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    تغییر رمز
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-red-200 text-red-600 hover:bg-red-50"
                    onClick={() => setDeleteStaffTarget({ id: u.id, fullName: u.fullName })}
                    disabled={busy !== null}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
        <Button
          className="mt-3 bg-red-600 hover:bg-red-700"
          onClick={() => {
            setStaffForm({ fullName: "", username: "", password: "" });
            setStaffDialogOpen(true);
          }}
          disabled={busy !== null}
        >
          <UserPlus className="h-4 w-4" />
          کارمند جدید
        </Button>
        <p className="mt-2 text-xs text-stone-400">
          تغییر پروفایل، لوگو و کارمندان فقط توسط «مدیر تعمیرگاه» امکان‌پذیر است.
        </p>
      </SectionCard>

      {/* مشتریان پورتال */}
      <SectionCard icon={<Users className="h-4 w-4" />} title="مشتریان پورتال" desc="مشتریانی که با شماره موبایلشان از پورتال برای شما رزرو ثبت کرده‌اند">
        {portalCustomers.length === 0 ? (
          <p className="py-4 text-center text-sm text-stone-400">هنوز مشتری از پورتال رزروی ثبت نکرده است.</p>
        ) : (
          <div className="space-y-2">
            {portalCustomers.map((c) => (
              <div
                key={c.phone}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-stone-50/60 px-4 py-2.5"
              >
                <div>
                  <p className="text-sm font-semibold text-stone-800">{c.name}</p>
                  <p dir="ltr" className="text-right text-xs tabular-nums text-stone-500">
                    {c.phone}
                  </p>
                </div>
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800">
                  {c.count.toLocaleString("fa-IR")} رزرو
                </span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* دیالوگ کارمند جدید */}
      <Dialog open={staffDialogOpen} onOpenChange={setStaffDialogOpen}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>کارمند جدید</DialogTitle>
            <DialogDescription>کارمند با این حساب به پنل تعمیرگاه دسترسی می‌یابد.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="نام و نام خانوادگی *">
              <Input
                value={staffForm.fullName}
                onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
              />
            </Field>
            <Field label="نام کاربری * (انگلیسی)">
              <Input
                dir="ltr"
                className="text-left"
                value={staffForm.username}
                onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                placeholder="karmand1"
              />
            </Field>
            <Field label="رمز عبور * (حداقل ۶ کاراکتر)">
              <Input
                dir="ltr"
                className="text-left"
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              disabled={busy !== null}
              onClick={async () => {
                const ok = await run("staff-add", () => createGarageStaffUser(staffForm));
                if (ok) setStaffDialogOpen(false);
              }}
            >
              {busy === "staff-add" && <Loader2 className="h-4 w-4 animate-spin" />}
              ثبت کارمند
            </Button>
            <Button variant="outline" onClick={() => setStaffDialogOpen(false)}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SessionsSection />

      {/* دیالوگ تغییر رمز کارمند */}
      <Dialog open={!!passTarget} onOpenChange={(v) => !v && setPassTarget(null)}>
        <DialogContent dir="rtl" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>تغییر رمز {passTarget?.fullName}</DialogTitle>
          </DialogHeader>
          <Field label="رمز جدید (حداقل ۶ کاراکتر)">
            <Input dir="ltr" className="text-left" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
          </Field>
          <DialogFooter className="gap-2">
            <Button
              className="bg-red-600 hover:bg-red-700"
              disabled={busy !== null || newPass.trim().length < 6}
              onClick={async () => {
                if (!passTarget) return;
                const ok = await run("staff-pass", () =>
                  resetGarageStaffPassword({ userId: passTarget.id, password: newPass })
                );
                if (ok) setPassTarget(null);
              }}
            >
              ذخیره رمز
            </Button>
            <Button variant="outline" onClick={() => setPassTarget(null)}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteStaffTarget}
        onOpenChange={(v) => !v && setDeleteStaffTarget(null)}
        title="حذف حساب کارمند"
        description={`حساب «${deleteStaffTarget?.fullName ?? ""}» برای همیشه حذف شود؟`}
        onConfirm={async () => {
          if (!deleteStaffTarget) return;
          await run("staff-del", () => deleteGarageStaffUser(deleteStaffTarget.id));
          setDeleteStaffTarget(null);
        }}
        busy={busy === "staff-del"}
      />
    </div>
  );
}


// ---------- نشست‌ها و امنیت ورود (ارتقای ۷) ----------

const SESSION_STATUS: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "فعال", cls: "bg-emerald-100 text-emerald-700" },
  REVOKED: { label: "خروج‌داده‌شده", cls: "bg-stone-200 text-stone-600" },
  EXPIRED: { label: "منقضی", cls: "bg-amber-100 text-amber-800" },
};

const ROLE_LABELS: Record<string, string> = {
  GARAGE_ADMIN: "مدیر",
  STAFF: "کارمند",
};

function SessionsSection() {
  const { toast } = useToast();
  const router = useRouter();
  const [rows, setRows] = useState<SessionRowDTO[] | null>(null);
  const [scope, setScope] = useState<"ALL_GARAGE" | "OWN_ONLY">("OWN_ONLY");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<SessionRowDTO | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [confirmAllGarage, setConfirmAllGarage] = useState(false);

  async function load() {
    setLoading(true);
    const result = await listGarageSessions();
    setLoading(false);
    if (result.ok && result.sessions) {
      setRows(result.sessions);
      setScope(result.scope ?? "OWN_ONLY");
    } else {
      setRows([]);
      if (result.message) toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(key: string, fn: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) {
    setBusy(key);
    const result = await fn();
    setBusy(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      if (after) after();
      await load();
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  const isAdmin = scope === "ALL_GARAGE";
  const activeCount = (rows ?? []).filter((r) => r.status === "ACTIVE").length;

  return (
    <div className="rounded-xl border bg-card shadow-sm" id="sessions-section">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-stone-800">نشست‌ها و امنیت ورود</h2>
            <p className="text-xs text-stone-500">
              دستگاه‌های واردشده به حساب {isAdmin ? "تعمیرگاه" : "خودتان"} — {activeCount.toLocaleString("fa-IR")} نشست فعال
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setConfirmOthers(true)} disabled={busy !== null}>
            <LogOut className="h-4 w-4" />
            خروج از دستگاه‌های دیگر من
          </Button>
          {isAdmin && (
            <Button
              variant="outline"
              className="border-red-200 text-red-600 hover:bg-red-50"
              onClick={() => setConfirmAllGarage(true)}
              disabled={busy !== null}
            >
              <ShieldCheck className="h-4 w-4" />
              بستن همهٔ نشست‌های تعمیرگاه
            </Button>
          )}
        </div>
      </div>
      <div className="p-5">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>کاربر</TableHead>
                <TableHead>دستگاه</TableHead>
                <TableHead>آی‌پی</TableHead>
                <TableHead>زمان ورود</TableHead>
                <TableHead>آخرین فعالیت</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={7} className="py-6 text-center text-stone-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </TableCell>
                </TableRow>
              )}
              {!loading && rows !== null && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-6 text-center text-sm text-stone-400">
                    هنوز نشستی ثبت نشده است — پس از ورود بعدی، دستگاه اینجا می‌آید.
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                (rows ?? []).map((r) => {
                  const st = SESSION_STATUS[r.status] ?? SESSION_STATUS.REVOKED;
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <p className="font-semibold text-stone-800">{r.userName}</p>
                        <p className="mt-0.5 text-xs text-stone-500">{ROLE_LABELS[r.role] ?? r.role}</p>
                      </TableCell>
                      <TableCell>
                        <p className="flex items-center gap-1.5 text-stone-700">
                          <MonitorSmartphone className="h-3.5 w-3.5 text-stone-400" />
                          {r.deviceLabel ?? "دستگاه ناشناس"}
                        </p>
                        {r.isCurrent && (
                          <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            این دستگاه
                          </span>
                        )}
                      </TableCell>
                      <TableCell dir="ltr" className="text-left font-mono text-xs text-stone-500">
                        {r.ip ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs"><JalaliText value={r.createdAt.slice(0, 10)} /></TableCell>
                      <TableCell className="text-xs"><JalaliText value={r.lastSeenAt.slice(0, 10)} /></TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                      </TableCell>
                      <TableCell className="text-left">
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
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </div>
        <p className="mt-3 text-xs leading-5 text-stone-500">
          هر ورود با دستگاه، مرورگر، آی‌پی و زمان ثبت می‌شود. نشستِ ۳۰ روز بی‌فعالیت خودکار منقضی
          می‌شود و با عوض‌کردن رمز هر حساب، همهٔ نشست‌های فعال آن بسته می‌شوند.
        </p>
      </div>

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(v) => !v && setRevokeTarget(null)}
        title={revokeTarget?.isCurrent ? "خروج از همین دستگاه" : "خروج از راه دور"}
        description={
          revokeTarget
            ? `نشست «${revokeTarget.deviceLabel ?? "دستگاه ناشناس"}» (${revokeTarget.userName}) بسته شود؟` +
              (revokeTarget.isCurrent ? " خودتان هم از پنل خارج می‌شوید." : "")
            : ""
        }
        confirmLabel="بستن نشست"
        tone="primary"
        onConfirm={async () => {
          const target = revokeTarget;
          setRevokeTarget(null);
          if (target) await run("revoke-" + target.id, () => revokeSessionAction(target.id));
        }}
        busy={busy !== null && revokeTarget === null}
      />
      <ConfirmDialog
        open={confirmOthers}
        onOpenChange={(v) => !v && setConfirmOthers(false)}
        title="خروج از دستگاه‌های دیگر"
        description="همهٔ نشست‌های فعال شما روی دستگاه‌های دیگر بسته می‌شود و باید در آن‌ها دوباره وارد شوید. ادامه می‌دهید؟"
        confirmLabel="بستن نشست‌های دیگر"
        tone="primary"
        onConfirm={async () => {
          setConfirmOthers(false);
          await run("revoke-others", () => revokeMyOtherSessions());
        }}
        busy={busy === "revoke-others"}
      />
      <ConfirmDialog
        open={confirmAllGarage}
        onOpenChange={(v) => !v && setConfirmAllGarage(false)}
        title="بستن همهٔ نشست‌های تعمیرگاه"
        description="همهٔ دستگاه‌های همهٔ کاربران تعمیرگاه (شامل خودتان و کارمندان) از حساب خارج می‌شوند — مثلاً وقتی موبایلی گم شده. ادامه می‌دهید؟"
        confirmLabel="بستن همهٔ نشست‌ها"
        tone="primary"
        onConfirm={async () => {
          setConfirmAllGarage(false);
          await run("revoke-all", () => revokeAllGarageSessions());
        }}
        busy={busy === "revoke-all"}
      />
    </div>
  );
}

// ---------- کارت همگام‌سازی نسخهٔ ویندوزی — کلید و راهنمای اتصال (ارتقای ۱۰) ----------

function SyncKeyCard() {
  const { toast } = useToast();
  const [info, setInfo] = useState<{ hasKey: boolean; maskedKey: string | null; baseUrl: string | null } | null>(null);
  const [freshKey, setFreshKey] = useState<string | null>(null); // کلید کامل فقط بلافاصله بعد از ساخت
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSyncKeyInfo().then((r) => {
      if (r.ok) {
        setInfo({ hasKey: !!r.hasKey, maskedKey: r.maskedKey ?? null, baseUrl: r.baseUrl ?? null });
      }
    });
  }, []);

  async function regen() {
    setConfirmRegen(false);
    setBusy(true);
    const r = await regenerateSyncKey();
    setBusy(false);
    if (r.ok && r.key) {
      setFreshKey(r.key);
      setInfo({ hasKey: true, maskedKey: r.maskedKey ?? null, baseUrl: r.baseUrl ?? null });
      toast({ title: "انجام شد", description: r.message });
    } else {
      toast({ title: "خطا", description: r.message, variant: "destructive" });
    }
  }

  function copyKey() {
    if (!freshKey) return;
    navigator.clipboard
      .writeText(freshKey)
      .then(() => toast({ title: "کپی شد", description: "کلید همگام‌سازی در حافظه کپی شد." }))
      .catch(() => toast({ title: "خطا", description: "کپی ناموفق بود — دستی انتخاب کنید.", variant: "destructive" }));
  }

  const baseUrl = info?.baseUrl || "https://آدرس-سایت-شما";
  const envKey = freshKey ?? info?.maskedKey ?? "کلید-اینجا";
  const envSnippet = "SYNC_MODE=local\nSYNC_SERVER_URL=" + baseUrl + "\nSYNC_KEY=" + envKey;

  return (
    <SectionCard
      icon={<KeyRound className="h-4 w-4" />}
      title="همگام‌سازی نسخهٔ ویندوزی (آفلاین)"
      desc="اتصال نسخهٔ نصب‌شده روی رایانهٔ تعمیرگاه به این سایت — داده‌ها دوطرفه همگام می‌شوند"
    >
      {!info?.hasKey ? (
        <div className="space-y-3">
          <p className="text-xs leading-5 text-stone-500">
            برای استفادهٔ هم‌زمان از نسخهٔ اینترنتی و نسخهٔ ویندوزی، یک کلید همگام‌سازی بسازید و
            آن را در نسخهٔ ویندوزی تنظیم کنید. این کلید فقط مخصوص تعمیرگاه خودتان است — هرکس کلید
            را داشته باشد به داده‌های تعمیرگاه شما دسترسی می‌یابد، پس آن را فقط در رایانهٔ خودتان
            وارد کنید.
          </p>
          <Button className="bg-red-600 hover:bg-red-700" disabled={busy} onClick={() => regen()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            ساخت کلید همگام‌سازی
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border bg-stone-50 px-3 py-2">
              <p className="text-[11px] text-stone-500">کلید فعلی</p>
              <p dir="ltr" className="text-left font-mono text-sm text-stone-700">{info.maskedKey}</p>
            </div>
            <Button variant="outline" disabled={busy} onClick={() => setConfirmRegen(true)}>
              <RefreshCw className="h-4 w-4" />
              تجدید کلید
            </Button>
          </div>

          {freshKey && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-xs font-bold text-emerald-800">
                کلید جدید فقط همین یک‌بار کامل نمایش داده می‌شود — همین حالا در نسخهٔ ویندوزی تنظیمش کنید:
              </p>
              <div dir="ltr" className="mt-2 flex items-center gap-2">
                <code className="flex-1 overflow-x-auto rounded bg-white px-2 py-1.5 font-mono text-xs text-stone-700">{freshKey}</code>
                <Button size="sm" variant="outline" onClick={copyKey}>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  کپی
                </Button>
              </div>
            </div>
          )}

          <div>
            <p className="mb-1.5 text-xs font-medium text-stone-700">
              در پوشهٔ نسخهٔ ویندوزی، این سه خط را به فایل <code dir="ltr" className="rounded bg-stone-100 px-1">.env</code> اضافه کنید و برنامه را دوباره اجرا کنید:
            </p>
            <pre dir="ltr" className="overflow-x-auto rounded-lg bg-stone-900 p-3 text-left font-mono text-xs leading-5 text-stone-100">
{envSnippet}
            </pre>
            {!freshKey && (
              <p className="mt-1.5 text-[11px] leading-5 text-stone-500">
                کلید ماسک‌شده است؛ برای دیدن خط کامل، با «تجدید کلید» کلید جدید بسازید و همان را در
                نسخهٔ ویندوزی بگذارید.
              </p>
            )}
          </div>

          <p className="text-[11px] leading-5 text-stone-500">
            بعد از تنظیم، نسخهٔ ویندوزی اول همهٔ داده‌ها را یک‌بار از سایت می‌گیرد (چند لحظه طول
            می‌کشد) و بعد از آن، هر تغییر دوطرفه همگام می‌شود. در گوشهٔ پایین صفحهٔ نسخهٔ ویندوزی
            نقطهٔ وضعیت همگام‌سازی را می‌بینید.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={confirmRegen}
        onOpenChange={(v) => !v && setConfirmRegen(false)}
        title="تجدید کلید همگام‌سازی"
        description="کلید قبلی باطل می‌شود و نسخهٔ ویندوزی باید با کلید جدید دوباره تنظیم شود. ادامه می‌دهید؟"
        confirmLabel="ساخت کلید جدید"
        tone="primary"
        onConfirm={regen}
        busy={busy}
      />
    </SectionCard>
  );
}
