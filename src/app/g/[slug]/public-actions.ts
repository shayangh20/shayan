"use server";

/**
 * ثبت نوبت عمومی از صفحه اختصاصی تعمیرگاه (/g/<slug>) — بدون نیاز به ورود بازدیدکننده.
 * حساب پورتال بر اساس شماره موبایل ساخته/پیدا می‌شود تا نوبت در پنل تعمیرگاه ثبت شود
 * و اگر بعداً همان شماره وارد پورتال شد، نوبت در حسابش دیده شود.
 */

import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { toLatinDigits, todayTehranIso } from "@/lib/jalali";
import { validateSlotPick, type GarageScheduleConfig } from "@/lib/schedule";

export type PublicBookingResult = { ok: boolean; message?: string };

export async function createPublicBooking(input: {
  slug: string;
  name: string;
  phone: string;
  date: string;
  slot: string;
  problem: string;
  vehicleMake: string;
  vehicleModel: string;
  vehiclePlate?: string;
}): Promise<PublicBookingResult> {
  try {
    const slug = String(input.slug || "").trim().toLowerCase();
    const garage = await db.garage.findUnique({ where: { slug } });
    if (!garage || garage.accessBlocked) {
      return { ok: false, message: "تعمیرگاه پیدا نشد یا در دسترس نیست." };
    }

    const name = String(input.name || "").trim().slice(0, 60);
    if (name.length < 2) {
      return { ok: false, message: "نام و نام خانوادگی را کامل بنویسید." };
    }

    const phone = toLatinDigits(String(input.phone || "")).replace(/[\s-]/g, "");
    if (!/^09\d{9}$/.test(phone)) {
      return { ok: false, message: "شماره موبایل معتبر نیست؛ مثل 09123456789 وارد کنید." };
    }

    const problem = String(input.problem || "").trim().slice(0, 1000);
    if (problem.length < 5) {
      return { ok: false, message: "شرح مشکل خودرو را کوتاه بنویسید (حداقل ۵ کاراکتر)." };
    }

    const vehicleMake = String(input.vehicleMake || "").trim().slice(0, 60);
    const vehicleModel = String(input.vehicleModel || "").trim().slice(0, 60);
    const vehiclePlate = String(input.vehiclePlate || "").trim().slice(0, 40) || null;
    if (!vehicleMake || !vehicleModel) {
      return { ok: false, message: "سازنده و مدل خودرو را وارد کنید (مثل ایران‌خودرو و پژو ۲۰۶)." };
    }

    const config: GarageScheduleConfig = {
      workStart: garage.workStart,
      workEnd: garage.workEnd,
      slotMinutes: garage.slotMinutes,
      slotCapacity: garage.slotCapacity,
      closedDays: garage.closedDays,
    };

    // شمارش نوبت‌های فعال همان تعمیرگاه برای کنترل ظرفیت (مثل مسیر پورتال)
    const fromIso = todayTehranIso();
    const active = await db.booking.findMany({
      where: {
        garageId: garage.id,
        date: { gte: fromIso },
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
      select: { date: true, slot: true },
    });
    const booked = new Map<string, number>();
    for (const b of active) {
      const key = `${b.date}|${b.slot}`;
      booked.set(key, (booked.get(key) ?? 0) + 1);
    }

    const error = validateSlotPick(config, booked, input.date, input.slot);
    if (error) return { ok: false, message: error };

    // حساب مشتری با همین شماره — موجود یا جدید (رمز تصادفی غیرقابل استفاده)
    const account = await db.portalAccount.upsert({
      where: { phone },
      update: {},
      create: { phone, fullName: name, passwordHash: randomBytes(32).toString("hex") },
    });

    const duplicate = await db.booking.findFirst({
      where: {
        portalAccountId: account.id,
        garageId: garage.id,
        date: input.date,
        slot: input.slot,
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      select: { id: true },
    });
    if (duplicate) {
      return { ok: false, message: "با این شماره قبلاً برای همین ساعت نوبت ثبت کرده‌اید." };
    }

    await db.booking.create({
      data: {
        portalAccountId: account.id,
        garageId: garage.id,
        date: input.date,
        slot: input.slot,
        problem,
        vehicleMake,
        vehicleModel,
        vehiclePlate,
        status: "PENDING",
      },
    });

    revalidatePath("/");
    revalidatePath(`/g/${slug}`);
    return { ok: true, message: "نوبت شما ثبت شد و در انتظار تأیید تعمیرگاه است." };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت نوبت: " + String(error) };
  }
}
