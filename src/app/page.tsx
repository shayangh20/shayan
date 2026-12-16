import { db } from "@/lib/db";
import { headers } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import { getSessionPortal } from "@/lib/portal-auth";
import { todayTehranIso, dateToIso } from "@/lib/jalali";
import { ensureStandardPlans } from "@/lib/trial";
import { vehicleLabel } from "@/lib/labels";
import { loadPortalData } from "@/lib/portal-data";
import { ShieldAlert } from "lucide-react";
import type {
  AdminData,
  AnalyticsDTO,
  AnalyticsBucketDTO,
  GarageData,
  GarageDTO,
  IntakeDTO,
  SubscriptionDTO,
  BookingDTO,
} from "@/lib/types";
import LoginScreen from "@/components/garageos/login-screen";
import Landing from "@/components/garageos/landing";
import AppShell, { AccessGate } from "@/components/garageos/app-shell";
import PortalApp from "@/components/garageos/portal-app";
import {
  AdminDashboard,
  GaragesView,
  PlansView,
  PortalCustomersView,
  SupportAdminView,
} from "@/components/garageos/admin-views";
import { PartsView } from "@/components/garageos/parts-view";
import { GarageSettingsView } from "@/components/garageos/garage-settings";
import { GarageSupportView } from "@/components/garageos/support-view";
import { SubscriptionsView } from "@/components/garageos/subscriptions-view";
import {
  GarageDashboard,
  VehiclesView,
} from "@/components/garageos/garage-views";
import { GarageSubscriptionView } from "@/components/garageos/garage-subscription";
import { IntakesView } from "@/components/garageos/intakes-view";
import { FinancialView } from "@/components/garageos/financial-view";
import { BookingsView } from "@/components/garageos/bookings-view";

export const dynamic = "force-dynamic";

function daysUntil(endIso: string): number {
  const today = todayTehranIso();
  const end = new Date(endIso + "T00:00:00Z").getTime();
  const now = new Date(today + "T00:00:00Z").getTime();
  return Math.ceil((end - now) / 86400000);
}

// ---------- داده‌های پنل مدیریت کل ----------

async function loadAdminData(): Promise<AdminData> {
  // تضمین وجود همه پلن‌های استاندارد + پلن تستی هفتگی رایگان (بدون دست‌زدن به داده‌ها)
  await ensureStandardPlans();
  const [
    garages,
    plans,
    subscriptions,
    payments,
    paymentInfoSetting,
    smsKeySetting,
    smsSenderSetting,
    portalAccounts,
    platformTickets,
    platformPhoneSetting,
    platformTextSetting,
    invoiceBrandingSetting,
  ] = await Promise.all([
    db.garage.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        users: { select: { id: true } },
        subscriptions: { orderBy: { startDate: "desc" }, include: { plan: true } },
      },
    }),
    db.subscriptionPlan.findMany({ orderBy: { durationMonths: "asc" } }),
    db.subscription.findMany({
      orderBy: { createdAt: "desc" },
      include: { garage: { select: { name: true } }, plan: true },
    }),
    db.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { garage: { select: { name: true } } },
    }),
    db.setting.findUnique({ where: { key: "payment_info" } }),
    db.setting.findUnique({ where: { key: "sms_api_key" } }),
    db.setting.findUnique({ where: { key: "sms_sender" } }),
    db.portalAccount.findMany({
      orderBy: { createdAt: "desc" },
      include: { bookings: { select: { garage: { select: { name: true } } } } },
    }),
    db.platformTicket.findMany({
      orderBy: { createdAt: "asc" },
      include: { garage: { select: { name: true } } },
    }),
    db.setting.findUnique({ where: { key: "platform_support_phone" } }),
    db.setting.findUnique({ where: { key: "platform_support_text" } }),
    db.setting.findUnique({ where: { key: "invoice_branding" } }),
  ]);

  const todayIso = todayTehranIso();

  const garageDTOs: GarageDTO[] = garages.map((g) => {
    const activeSub =
      g.subscriptions.find((s) => s.status === "active") ??
      g.subscriptions.find((s) => s.status === "pending") ??
      null;
    return {
      id: g.id,
      name: g.name,
      ownerName: g.ownerName,
      phone: g.phone,
      address: g.address,
      createdAt: dateToIso(g.createdAt),
      accessBlocked: g.accessBlocked,
      blockReason: g.blockReason,
      slug: g.slug,
      showInDirectory: g.showInDirectory,
      usersCount: g.users.length,
      activeSubscription: activeSub
        ? {
            id: activeSub.id,
            planTitle: activeSub.plan?.title ?? null,
            amount: activeSub.amount,
            start: dateToIso(activeSub.startDate),
            end: dateToIso(activeSub.endDate),
            status: activeSub.status,
            daysLeft: activeSub.status === "active" ? daysUntil(dateToIso(activeSub.endDate)) : null,
          }
        : null,
    };
  });

  const subscriptionDTOs: SubscriptionDTO[] = subscriptions.map((s) => ({
    id: s.id,
    garageId: s.garageId,
    garageName: s.garage.name,
    planId: s.planId,
    planTitle: s.plan?.title ?? null,
    planDurationMonths: s.plan?.durationMonths ?? null,
    amount: s.amount,
    start: dateToIso(s.startDate),
    end: dateToIso(s.endDate),
    status: s.status,
    renewedFromId: s.renewedFromId,
    paymentRef: s.paymentRef,
    wantsDedicatedLink: s.wantsDedicatedLink,
    contractAcceptedAt: s.contractAcceptedAt ? dateToIso(s.contractAcceptedAt) : null,
    adminNote: s.adminNote,
    createdAt: dateToIso(s.createdAt),
  }));

  const paidPayments = payments.filter((p) => p.status === "paid");
  const monthPrefix = todayIso.slice(0, 7);

  return {
    stats: {
      garagesCount: garages.length,
      activeSubscriptions: subscriptions.filter((s) => s.status === "active").length,
      totalRevenue: paidPayments.reduce((sum, p) => sum + p.amount, 0),
      monthRevenue: paidPayments
        .filter((p) => p.paidAt && dateToIso(p.paidAt).startsWith(monthPrefix))
        .reduce((sum, p) => sum + p.amount, 0),
    },
    garages: garageDTOs,
    plans: plans.map((p) => ({
      id: p.id,
      title: p.title,
      durationMonths: p.durationMonths,
      price: p.price,
      discountPercent: p.discountPercent,
      isActive: p.isActive,
    })),
    subscriptions: subscriptionDTOs,
    payments: payments.map((p) => ({
      id: p.id,
      garageId: p.garageId,
      garageName: p.garage.name,
      subscriptionId: p.subscriptionId,
      amount: p.amount,
      method: p.method,
      status: p.status,
      note: p.note,
      paidAt: p.paidAt ? dateToIso(p.paidAt) : null,
      createdAt: dateToIso(p.createdAt),
    })),
    paymentInfo: paymentInfoSetting?.value ?? null,
    sms: {
      apiKey: smsKeySetting?.value || null,
      sender: smsSenderSetting?.value || null,
    },
    portalAccounts: portalAccounts.map((a) => ({
      id: a.id,
      fullName: a.fullName,
      phone: a.phone,
      createdAt: dateToIso(a.createdAt),
      bookingsCount: a.bookings.length,
      garages: Array.from(new Set(a.bookings.map((b) => b.garage.name))),
    })),
    platformTickets: platformTickets.map((t) => ({
      id: t.id,
      garageId: t.garageId,
      garageName: t.garage.name,
      sender: t.sender,
      body: t.body,
      createdAt: t.createdAt.toISOString(),
    })),
    platformSettings: {
      phone: platformPhoneSetting?.value ?? "",
      text: platformTextSetting?.value ?? "",
      invoiceBranding: invoiceBrandingSetting?.value === "1",
    },
  };
}

// ---------- نمودار آماری: پذیرش و درآمد به تفکیک هفته / ماه / سال ----------

function faBucketLabel(isoDate: string, opts: Intl.DateTimeFormatOptions): string {
  return new Date(isoDate + "T12:00:00Z").toLocaleDateString("fa-IR", opts);
}

function buildAnalytics(intakes: { receivedAt: Date; paidAmount: number }[]): AnalyticsDTO {
  const byDay = new Map<string, { intakes: number; revenue: number }>();
  for (const i of intakes) {
    const key = i.receivedAt.toISOString().slice(0, 10);
    const cur = byDay.get(key) ?? { intakes: 0, revenue: 0 };
    cur.intakes += 1;
    cur.revenue += i.paidAmount;
    byDay.set(key, cur);
  }
  const now = new Date();
  // هفته: ۷ روز اخیر
  const week: AnalyticsBucketDTO[] = [];
  for (let d = 6; d >= 0; d--) {
    const iso = new Date(now.getTime() - d * 86400000).toISOString().slice(0, 10);
    const cur = byDay.get(iso) ?? { intakes: 0, revenue: 0 };
    week.push({ label: faBucketLabel(iso, { weekday: "short" }), ...cur });
  }
  // ماه: ۳۰ روز اخیر
  const month: AnalyticsBucketDTO[] = [];
  for (let d = 29; d >= 0; d--) {
    const iso = new Date(now.getTime() - d * 86400000).toISOString().slice(0, 10);
    const cur = byDay.get(iso) ?? { intakes: 0, revenue: 0 };
    month.push({ label: faBucketLabel(iso, { day: "numeric", month: "short" }), ...cur });
  }
  // سال: ۱۲ ماه اخیر
  const byMonth = new Map<string, { intakes: number; revenue: number }>();
  for (const [iso, v] of byDay) {
    const key = iso.slice(0, 7);
    const cur = byMonth.get(key) ?? { intakes: 0, revenue: 0 };
    cur.intakes += v.intakes;
    cur.revenue += v.revenue;
    byMonth.set(key, cur);
  }
  const year: AnalyticsBucketDTO[] = [];
  for (let m = 11; m >= 0; m--) {
    const d = new Date(now.getFullYear(), now.getMonth() - m, 15);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const cur = byMonth.get(key) ?? { intakes: 0, revenue: 0 };
    year.push({ label: d.toLocaleDateString("fa-IR", { month: "long" }), ...cur });
  }
  return { week, month, year };
}

// ---------- داده‌های پنل تعمیرگاه ----------

async function loadGarageData(garageId: string): Promise<GarageData | null> {
  const garage = await db.garage.findUnique({
    where: { id: garageId },
    include: {
      customers: {
        orderBy: { createdAt: "desc" },
        include: { vehicles: { select: { id: true } }, intakes: { select: { id: true } } },
      },
      vehicles: {
        orderBy: { createdAt: "desc" },
        include: { customer: { select: { fullName: true } } },
      },
      intakes: {
        orderBy: { createdAt: "desc" },
        include: {
          items: true,
          payments: { orderBy: { createdAt: "asc" } },
          photos: { select: { id: true, mime: true, thumb: true, caption: true } },
          invoiceFiles: { select: { id: true, fileName: true, size: true, createdAt: true } },
          customer: { select: { fullName: true, phone: true } },
          vehicle: true,
        },
      },
      bookings: {
        orderBy: { createdAt: "desc" },
        include: { portalAccount: { select: { fullName: true, phone: true } } },
      },
      parts: { orderBy: { createdAt: "desc" } },
      purchases: {
        orderBy: { createdAt: "desc" },
        include: {
          items: { include: { part: { select: { title: true } } } },
          files: { select: { id: true, fileName: true, size: true, mime: true, createdAt: true } },
        },
      },
      users: { orderBy: { createdAt: "asc" } },
      settings: true,
      supportThreads: {
        orderBy: { lastAt: "desc" },
        include: {
          portalAccount: { select: { fullName: true, phone: true } },
          messages: { orderBy: { createdAt: "asc" } },
        },
      },
      platformMessages: { orderBy: { createdAt: "asc" } },
      subscriptions: {
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { plan: true },
      },
    },
  });
  if (!garage) return null;

  // تضمین وجود همه پلن‌های استاندارد + پلن تستی هفتگی رایگان (بدون دست‌زدن به داده‌ها)
  await ensureStandardPlans();

  // پلن‌های فعال برای خرید + اطلاعات پرداخت مدیر + اطلاعات پشتیبانی مدیر سیستم
  const [activePlans, paymentInfoSetting, platformPhoneSetting, platformTextSetting, invoiceBrandingSetting] = await Promise.all([
    db.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { durationMonths: "asc" } }),
    db.setting.findUnique({ where: { key: "payment_info" } }),
    db.setting.findUnique({ where: { key: "platform_support_phone" } }),
    db.setting.findUnique({ where: { key: "platform_support_text" } }),
    db.setting.findUnique({ where: { key: "invoice_branding" } }),
  ]);

  const now = Date.now();
  const monthPrefix = todayTehranIso().slice(0, 7);

  const intakeDTOs: IntakeDTO[] = garage.intakes.map((i) => ({
    id: i.id,
    customerId: i.customerId,
    customerName: i.customer.fullName,
    customerPhone: i.customer.phone,
    vehicleId: i.vehicleId,
    vehicleLabel: vehicleLabel(i.vehicle),
    vehiclePlate: i.vehicle.plate,
    status: i.status,
    problemDesc: i.problemDesc,
    diagnosis: i.diagnosis,
    mileageIn: i.mileageIn,
    mileageOut: i.mileageOut,
    receivedAt: i.receivedAt.toISOString(),
    deliveredAt: i.deliveredAt ? i.deliveredAt.toISOString() : null,
    discount: i.discount,
    paidAmount: i.paidAmount,
    invoiceNotes: i.invoiceNotes,
    shareInvoice: i.shareInvoice,
    items: i.items.map((it) => ({
      id: it.id,
      itemType: it.itemType,
      title: it.title,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      totalPrice: it.quantity * it.unitPrice,
    })),
    payments: i.payments.map((pm) => ({
      id: pm.id,
      amount: pm.amount,
      note: pm.note,
      createdAt: pm.createdAt.toISOString(),
    })),
    photos: i.photos.map((p) => ({
      id: p.id,
      mime: p.mime,
      thumb: p.thumb,
      caption: p.caption,
    })),
    invoiceFiles: i.invoiceFiles.map((f) => ({
      id: f.id,
      fileName: f.fileName,
      size: f.size,
      createdAt: f.createdAt.toISOString(),
    })),
  }));

  const bookingDTOs: BookingDTO[] = garage.bookings.map((b) => ({
    id: b.id,
    garageId: b.garageId,
    customerName: b.portalAccount.fullName,
    customerPhone: b.portalAccount.phone,
    date: b.date,
    slot: b.slot,
    problem: b.problem,
    vehicleLabel: [b.vehicleMake, b.vehicleModel].filter(Boolean).join(" ") + (b.vehiclePlate ? ` — ${b.vehiclePlate}` : ""),
    status: b.status,
    intakeId: b.intakeId,
    garageReply: b.garageReply,
    rejectReason: b.rejectReason,
    createdAt: b.createdAt.toISOString(),
  }));

  const subToDto = (s: (typeof garage.subscriptions)[number]): SubscriptionDTO => ({
    id: s.id,
    garageId: s.garageId,
    garageName: garage.name,
    planId: s.planId,
    planTitle: s.plan?.title ?? null,
    planDurationMonths: s.plan?.durationMonths ?? null,
    amount: s.amount,
    start: dateToIso(s.startDate),
    end: dateToIso(s.endDate),
    status: s.status,
    renewedFromId: s.renewedFromId,
    paymentRef: s.paymentRef,
    wantsDedicatedLink: s.wantsDedicatedLink,
    contractAcceptedAt: s.contractAcceptedAt ? dateToIso(s.contractAcceptedAt) : null,
    adminNote: s.adminNote,
    createdAt: dateToIso(s.createdAt),
  });

  const allSubs = garage.subscriptions.map(subToDto);
  const activeSub = allSubs.find((s) => s.status === "active") ?? null;
  const subRequests = allSubs.filter((s) => s.status === "pending" || s.status === "rejected");
  const todayIso = todayTehranIso();

  return {
    garage: {
      id: garage.id,
      name: garage.name,
      ownerName: garage.ownerName,
      phone: garage.phone,
      address: garage.address,
    },
    stats: {
      customersCount: garage.customers.length,
      vehiclesCount: garage.vehicles.length,
      openIntakes: intakeDTOs.filter(
        (i) => i.status !== "DELIVERED"
      ).length,
      readyIntakes: intakeDTOs.filter((i) => i.status === "READY").length,
      monthRevenue: intakeDTOs
        .filter((i) => i.receivedAt.startsWith(monthPrefix))
        .reduce((s, i) => s + i.paidAmount, 0),
      pendingBookings: bookingDTOs.filter((b) => b.status === "PENDING").length,
    },
    subscription: activeSub,
    subRequests,
    plans: activePlans.map((p) => ({
      id: p.id,
      title: p.title,
      durationMonths: p.durationMonths,
      price: p.price,
      discountPercent: p.discountPercent,
      isActive: p.isActive,
    })),
    access: {
      blocked: garage.accessBlocked,
      reason: garage.blockReason,
      hasActive: !!activeSub && activeSub.end >= todayIso,
      daysLeft: activeSub ? daysUntil(activeSub.end) : null,
    },
    paymentInfo: paymentInfoSetting?.value ?? null,
    customers: garage.customers.map((c) => ({
      id: c.id,
      fullName: c.fullName,
      phone: c.phone,
      address: c.address,
      notes: c.notes,
      createdAt: dateToIso(c.createdAt),
      vehiclesCount: c.vehicles.length,
      intakesCount: c.intakes.length,
    })),
    vehicles: garage.vehicles.map((v) => ({
      id: v.id,
      customerId: v.customerId,
      customerName: v.customer.fullName,
      make: v.make,
      model: v.model,
      trim: v.trim,
      year: v.year,
      color: v.color,
      plate: v.plate,
      vin: v.vin,
      engineNo: v.engineNo,
      fuelType: v.fuelType,
      gearbox: v.gearbox,
      mileage: v.mileage,
      notes: v.notes,
      createdAt: dateToIso(v.createdAt),
    })),
    intakes: intakeDTOs,
    bookings: bookingDTOs,
    staff: garage.users.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      createdAt: u.createdAt.toISOString(),
    })),
    parts: garage.parts.map((p) => ({
      id: p.id,
      title: p.title,
      kind: p.kind,
      unitPrice: p.unitPrice,
      buyPrice: p.buyPrice,
      stock: p.stock,
      minStock: p.minStock,
      note: p.note,
      createdAt: p.createdAt.toISOString(),
    })),
    purchases: garage.purchases.map((inv) => ({
      id: inv.id,
      vendorName: inv.vendorName,
      vendorPhone: inv.vendorPhone,
      status: inv.status,
      total: inv.total,
      paymentStatus: inv.paymentStatus,
      note: inv.note,
      finalizedAt: inv.finalizedAt ? inv.finalizedAt.toISOString() : null,
      createdAt: inv.createdAt.toISOString(),
      items: inv.items.map((it) => ({
        id: it.id,
        partId: it.partId,
        title: it.title,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.totalPrice,
      })),
      files: inv.files.map((f) => ({
        id: f.id,
        fileName: f.fileName,
        size: f.size,
        mime: f.mime,
        createdAt: f.createdAt.toISOString(),
      })),
    })),
    settings: {
      logoData: garage.settings?.logoData ?? null,
      logoMime: garage.settings?.logoMime ?? null,
      invoiceFooter: garage.settings?.invoiceFooter ?? null,
      supportPhone: garage.settings?.supportPhone ?? null,
      supportText: garage.settings?.supportText ?? null,
    },
    analytics: buildAnalytics(garage.intakes),
    supportThreads: garage.supportThreads.map((t) => ({
      id: t.id,
      portalName: t.portalAccount.fullName,
      portalPhone: t.portalAccount.phone,
      lastAt: t.lastAt.toISOString(),
      messages: t.messages.map((m) => ({
        id: m.id,
        sender: m.sender,
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      })),
    })),
    platformTickets: garage.platformMessages.map((t) => ({
      id: t.id,
      garageId: t.garageId,
      garageName: garage.name,
      sender: t.sender,
      body: t.body,
      createdAt: t.createdAt.toISOString(),
    })),
    platformSupport: {
      phone: platformPhoneSetting?.value ?? "",
      text: platformTextSetting?.value ?? "",
      invoiceBranding: invoiceBrandingSetting?.value === "1",
    },
  };
}

// ---------- داده‌های پورتال مشتری → منتقل شد به src/lib/portal-data.ts ----------

// ---------- صفحه اصلی ----------

// درب ساب‌دامنه‌ها: admin.<دامنه> فقط پنل مدیر، portal.<دامنه> فقط پورتال مشتریان،
// panel.<دامنه> درب تعمیرگاه‌ها (مستقیم ورود پرسنل)
function AccessDenied() {
  return (
    <div
      dir="rtl"
      className="flex min-h-screen items-center justify-center bg-stone-950 p-6 text-center"
    >
      <div className="max-w-md space-y-4">
        <ShieldAlert className="mx-auto h-10 w-10 text-red-500" />
        <h1 className="text-xl font-bold text-stone-100">
          دسترسی از این آدرس مجاز نیست
        </h1>
        <p className="text-sm leading-6 text-stone-400">
          این ساب‌دامنه فقط برای بخش خاصی از سامانه است؛ برای بقیه کارها از آدرس
          اصلی سایت وارد شوید.
        </p>
        <a
          href="/"
          className="inline-block rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-500"
        >
          رفتن به سایت اصلی
        </a>
      </div>
    </div>
  );
}

export default async function Home() {
  const forcedView = (await headers()).get("x-mg-view") ?? "";

  const portal = await getSessionPortal();
  if (portal) {
    if (forcedView === "admin" || forcedView === "panel") return <AccessDenied />;
    const data = await loadPortalData(portal);
    return <PortalApp data={data} />;
  }

  const user = await getSessionUser();
  if (!user) {
    // بازدیدکننده بدون نشست: اول لندینگ؛ با «ثبت‌نام / ورود» به صفحه ورود (/login) می‌رود
    if (forcedView === "admin" || forcedView === "panel") return <LoginScreen />;
    if (forcedView === "portal") return <LoginScreen initialTab="customer" />;
    return <Landing />;
  }

  if (user.role === "SUPER_ADMIN") {
    if (forcedView === "portal") return <AccessDenied />;
    const data = await loadAdminData();
    return (
      <AppShell
        user={user}
        navKey="admin"
        views={{
          dashboard: <AdminDashboard data={data} />,
          garages: <GaragesView data={data} />,
          plans: <PlansView data={data} />,
          subscriptions: <SubscriptionsView data={data} />,
          customers: <PortalCustomersView data={data} />,
          support: <SupportAdminView data={data} />,
        }}
      />
    );
  }

  // حساب کارگاهی (مدیر تعمیرگاه / پرسنل): در درب ادمین و درب پورتال جایی ندارد
  if (forcedView === "admin" || forcedView === "portal") {
    return <AccessDenied />;
  }

  if (!user.garageId) {
    return <LoginScreen initialError="حساب کاربری شما به هیچ تعمیرگاهی متصل نیست." />;
  }

  const data = await loadGarageData(user.garageId);
  if (!data) {
    return <LoginScreen initialError="تعمیرگاه مربوط به حساب شما پیدا نشد." />;
  }

  // کنترل دسترسی: بلاک دستی مدیر یا نبود/انقضای اشتراک فعال → فقط بخش اشتراک باز است
  if (data.access.blocked || !data.access.hasActive) {
    return (
      <AccessGate
        user={user}
        blocked={data.access.blocked}
        reason={data.access.reason}
        hasActive={data.access.hasActive}
        daysLeft={data.access.daysLeft}
      >
        <GarageSubscriptionView data={data} />
      </AccessGate>
    );
  }

  return (
    <AppShell
      user={user}
      navKey="garage"
      views={{
        dashboard: <GarageDashboard data={data} />,
        bookings: <BookingsView data={data} />,
        vehicles: <VehiclesView data={data} />,
        intakes: <IntakesView data={data} />,
        financial: <FinancialView data={data} />,
        parts: <PartsView data={data} />,
        settings: <GarageSettingsView data={data} />,
        support: <GarageSupportView data={data} />,
        subscription: <GarageSubscriptionView data={data} />,
      }}
    />
  );
}
