// داده‌های پورتال مشتری — مشترک بین صفحه اصلی و صفحه اختصاصی تعمیرگاه (/g/<slug>)

import { db } from "@/lib/db";
import { todayTehranIso } from "@/lib/jalali";
import { buildSchedule, type GarageScheduleConfig } from "@/lib/schedule";
import { vehicleLabel } from "@/lib/labels";
import type {
  PortalData,
  PortalGarageDTO,
  PortalVehicleDTO,
  PortalBookingDTO,
  PortalPhotoDTO,
  PortalThreadDTO,
} from "@/lib/types";
import type { SessionPortal } from "@/lib/portal-auth";

/** وضعیت‌های رزرو که ظرفیت نوبت را اشغال می‌کنند */
const ACTIVE_BOOKING_STATUSES = ["PENDING", "CONFIRMED", "CONVERTED"] as const;

/** تعمیرگاه‌های مجاز در لیست عمومی: بدون بلاک + اشتراک فعال + نمایش در لیست */
const DIRECTORY_WHERE = {
  accessBlocked: false,
  showInDirectory: true,
  subscriptions: { some: { status: "active" } },
};

/** رزروهای فعال یک تعمیرگاه از امروز به بعد (برای محاسبه ظرفیت آزاد) */
export async function activeBookingsOf(
  garageId: string
): Promise<{ date: string; slot: string }[]> {
  const today = todayTehranIso();
  return db.booking.findMany({
    where: {
      garageId,
      status: { in: [...ACTIVE_BOOKING_STATUSES] },
      date: { gte: today },
    },
    select: { date: true, slot: true },
  });
}

/** ساخت DTO تعمیرگاه پورتال از رکورد دیتابیس + فهرست رزروهای فعال */
export function garageToPortalDto(
  g: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    workStart: string;
    workEnd: string;
    slotMinutes: number;
    slotCapacity: number;
    closedDays: string;
  },
  bookings: { date: string; slot: string }[],
  settings?: { logoData: string | null; logoMime: string | null; invoiceFooter: string | null } | null
): PortalGarageDTO {
  const booked = new Map<string, number>();
  for (const b of bookings) {
    const key = `${b.date}|${b.slot}`;
    booked.set(key, (booked.get(key) ?? 0) + 1);
  }
  const config: GarageScheduleConfig = {
    workStart: g.workStart,
    workEnd: g.workEnd,
    slotMinutes: g.slotMinutes,
    slotCapacity: g.slotCapacity,
    closedDays: g.closedDays,
  };
  return {
    id: g.id,
    name: g.name,
    address: g.address,
    phone: g.phone,
    workStart: g.workStart,
    workEnd: g.workEnd,
    slotMinutes: g.slotMinutes,
    slotCapacity: g.slotCapacity,
    days: buildSchedule(config, booked),
    logoData: settings?.logoData ?? null,
    logoMime: settings?.logoMime ?? null,
    invoiceFooter: settings?.invoiceFooter ?? null,
  };
}

/** همه داده‌های پورتال مشتری: تعمیرگاه‌های لیست عمومی + خودروها + رزروها */
export async function loadPortalData(portal: SessionPortal): Promise<PortalData> {
  const today = todayTehranIso();

  // تعمیرگاه‌های فعال (بدون بلاک) با اشتراک فعال + برنامه نوبت‌دهی ۱۴ روز آینده
  const garages = await db.garage.findMany({
    where: DIRECTORY_WHERE,
    orderBy: { createdAt: "asc" },
    include: {
      subscriptions: { where: { status: "active" }, take: 1 },
      settings: { select: { logoData: true, logoMime: true, invoiceFooter: true } },
      bookings: {
        where: { status: { in: [...ACTIVE_BOOKING_STATUSES] }, date: { gte: today } },
        select: { date: true, slot: true },
      },
    },
  });

  const garageDTOs: PortalGarageDTO[] = garages.map((g) =>
    garageToPortalDto(g, g.bookings, g.settings)
  );

  // خودروهای مشتری: همه خودروهایی که مالکشان با شماره موبایل حساب پورتال یکی است
  const customers = await db.customer.findMany({
    where: { phone: portal.phone },
    include: {
      garage: { select: { name: true } },
      vehicles: {
        orderBy: { createdAt: "desc" },
        include: {
          intakes: {
            orderBy: { createdAt: "desc" },
            include: {
              items: true,
              photos: { select: { id: true, mime: true, thumb: true, caption: true } },
              invoiceFiles: { select: { id: true, fileName: true, size: true, createdAt: true } },
            },
          },
        },
      },
    },
  });

  const vehicleDTOs: PortalVehicleDTO[] = [];
  const seenVehicles = new Set<string>();
  for (const c of customers) {
    for (const v of c.vehicles) {
      if (seenVehicles.has(v.id)) continue;
      seenVehicles.add(v.id);
      vehicleDTOs.push({
        id: v.id,
        garageId: v.garageId,
        garageName: c.garage.name,
        make: v.make,
        model: v.model,
        trim: v.trim,
        year: v.year,
        color: v.color,
        plate: v.plate,
        mileage: v.mileage,
        intakes: v.intakes.map((i) => ({
          id: i.id,
          garageName: c.garage.name,
          status: i.status,
          customerName: c.fullName,
          customerPhone: c.phone,
          vehicleLabel: vehicleLabel(v),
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
          photos: i.photos.map((p): PortalPhotoDTO => ({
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
        })),
      });
    }
  }

  // رزروهای مشتری
  const bookings = await db.booking.findMany({
    where: { portalAccountId: portal.id },
    orderBy: { createdAt: "desc" },
    include: { garage: { select: { name: true } } },
  });
  const bookingDTOs: PortalBookingDTO[] = bookings.map((b) => ({
    id: b.id,
    garageId: b.garageId,
    garageName: b.garage.name,
    date: b.date,
    slot: b.slot,
    problem: b.problem,
    vehicleLabel:
      [b.vehicleMake, b.vehicleModel].filter(Boolean).join(" ") +
      (b.vehiclePlate ? ` — ${b.vehiclePlate}` : ""),
    status: b.status,
    intakeId: b.intakeId,
    garageReply: b.garageReply,
    rejectReason: b.rejectReason,
    createdAt: b.createdAt.toISOString(),
  }));

  // گفت‌وگوهای پشتیبانی این مشتری با تعمیرگاه‌ها
  const threads = await db.supportThread.findMany({
    where: { portalAccountId: portal.id },
    orderBy: { lastAt: "desc" },
    include: {
      garage: {
        select: { name: true, phone: true, settings: { select: { supportPhone: true, supportText: true } } },
      },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  const support: PortalThreadDTO[] = threads.map((t) => ({
    id: t.id,
    garageId: t.garageId,
    garageName: t.garage.name,
    garagePhone: t.garage.phone,
    supportPhone: t.garage.settings?.supportPhone ?? null,
    supportText: t.garage.settings?.supportText ?? null,
    lastAt: t.lastAt.toISOString(),
    messages: t.messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
  }));

  // برندینگ فاکتورها و شماره پشتیبانی سیستم (تنظیم مدیر کل)
  const [brandingSetting, platformPhoneSetting] = await Promise.all([
    db.setting.findUnique({ where: { key: "invoice_branding" } }),
    db.setting.findUnique({ where: { key: "platform_support_phone" } }),
  ]);

  return {
    account: { fullName: portal.fullName, phone: portal.phone },
    garages: garageDTOs,
    vehicles: vehicleDTOs,
    bookings: bookingDTOs,
    support,
    invoiceBranding: brandingSetting?.value === "1",
    platformPhone: platformPhoneSetting?.value ?? "",
  };
}
