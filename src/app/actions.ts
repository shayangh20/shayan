"use server";

/**
 * عملیات سروری MyGarage — بخش احراز هویت و پنل تعمیرگاه
 */

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import {
  authenticate,
  getSessionUser,
  clearSessionCookie,
  setSessionCookie,
  revokeAllSessionsOfUser,
} from "@/lib/auth";
import { parseAmount, toLatinDigits, todayTehranIso, jalaliToIso } from "@/lib/jalali";
import { normalizePlate } from "@/lib/plate";
import { hashPassword } from "@/lib/password";
import { TRIAL_PLAN_TITLE, trialEndIso } from "@/lib/trial";
import {
  applySaleMovements,
  reverseSaleMovements,
  resyncSaleMovements,
} from "@/lib/inventory";

export type ActionResult = { ok: boolean; message?: string };

const INTAKE_STATUSES = ["PENDING_REVIEW", "REPAIRING", "WAITING_PARTS", "READY", "DELIVERED"];

function refresh() {
  revalidatePath("/");
}

// ---------- احراز هویت ----------

export async function loginAction(
  username: string,
  password: string
): Promise<ActionResult> {
  try {
    const result = await authenticate(username, password);
    if (!result.ok) return { ok: false, message: result.message };
    refresh();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: "خطا در ورود: " + String(error) };
  }
}

export async function logoutAction(): Promise<ActionResult> {
  await clearSessionCookie();
  refresh();
  return { ok: true };
}

// ---------- ثبت‌نام خودکار تعمیرگاه ----------

/**
 * ثبت‌نام تعمیرگاه جدید توسط خود مالک/مدیر (بدون دخالت مدیر کل):
 * ۱) تعمیرگاه ساخته می‌شود ۲) کاربر مدیر با نام کاربری = شماره موبایل
 * ۳) اشتراک دوره تستی هفتگی رایگان فعال می‌شود ۴) همان لحظه وارد پنل می‌شود.
 */
export async function garageRegisterAction(input: {
  garageName: string;
  ownerName: string;
  phone: string;
  address?: string;
  password: string;
}): Promise<ActionResult> {
  try {
    const garageName = (input.garageName || "").trim().slice(0, 80);
    const ownerName = (input.ownerName || "").trim().slice(0, 80);
    const address = (input.address || "").trim().slice(0, 200) || null;
    const phone = toLatinDigits(String(input.phone || "")).replace(/[\s-]/g, "");
    const password = typeof input.password === "string" ? input.password : "";

    if (garageName.length < 3) {
      return { ok: false, message: "نام تعمیرگاه را کامل وارد کنید." };
    }
    if (ownerName.length < 3) {
      return { ok: false, message: "نام و نام خانوادگی مدیر را کامل وارد کنید." };
    }
    if (!/^09\d{9}$/.test(phone)) {
      return { ok: false, message: "شماره موبایل معتبر نیست. مثال: 09121234567" };
    }
    if (password.length < 6) {
      return { ok: false, message: "رمز عبور باید حداقل ۶ کاراکتر باشد." };
    }

    const existing = await db.user.findUnique({ where: { username: phone } });
    if (existing) {
      return {
        ok: false,
        message: "با این شماره موبایل قبلاً حسابی ساخته شده است. وارد شوید یا شماره دیگری بزنید.",
      };
    }

    const created = await db.$transaction(async (tx) => {
      // پلن دوره تستی هفتگی رایگان را تضمین کن (مثل ensureStandardPlans)
      let plan = await tx.subscriptionPlan.findFirst({
        where: { title: TRIAL_PLAN_TITLE },
      });
      if (!plan) {
        plan = await tx.subscriptionPlan.create({
          data: { title: TRIAL_PLAN_TITLE, durationMonths: 0, price: 0 },
        });
      }

      const garage = await tx.garage.create({
        data: { name: garageName, ownerName, phone, address },
      });
      const user = await tx.user.create({
        data: {
          username: phone, // ورود با شماره موبایل = نام کاربری
          password: hashPassword(password),
          fullName: ownerName,
          role: "GARAGE_ADMIN",
          garageId: garage.id,
        },
      });
      await tx.subscription.create({
        data: {
          garageId: garage.id,
          planId: plan.id,
          amount: 0,
          startDate: new Date(),
          // پایان دوره تستی (inclusive) — همان محاسبه دوره تستی هفتگی سیستم
          endDate: new Date(trialEndIso(todayTehranIso()) + "T00:00:00Z"),
          status: "active",
          contractAcceptedAt: new Date(),
          adminNote: "ثبت‌نام خودکار — دوره تستی هفتگی رایگان",
        },
      });
      return user;
    });

    await setSessionCookie(created.id);
    refresh();
    return { ok: true, message: "ثبت‌نام انجام شد. خوش آمدید!" };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت‌نام: " + String(error) };
  }
}

// ---------- ابزارهای دسترسی ----------

async function requireGarageUser() {
  const user = await getSessionUser();
  if (!user || !user.garageId) return null;
  return user;
}

// ---------- اشتراک: درخواست خرید پلن توسط تعمیرگاه ----------

/**
 * تعمیرگاه پلن را انتخاب، قرارداد را می‌پذیرد و شماره پیگیری واریز را ثبت می‌کند.
 * اشتراک با وضعیت pending ثبت می‌شود و پس از تأیید مدیر کل فعال می‌گردد.
 * توجه: این اکشن حتی وقتی پنل قفل است باید کار کند (راه بازگشت دسترسی).
 */
export async function requestSubscription(input: {
  planId: string;
  paymentRef: string;
  wantsLink?: boolean;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const plan = await db.subscriptionPlan.findUnique({ where: { id: input.planId } });
    if (!plan || !plan.isActive) {
      return { ok: false, message: "پلن انتخابی معتبر نیست یا غیرفعال است." };
    }

    // پلن رایگان (مثل دوره تستی هفتگی): نیازی به شماره پیگیری واریز نیست
    const isFree = plan.price <= 0;
    let paymentRef: string | null = null;
    if (!isFree) {
      paymentRef = optionalString(input.paymentRef, 60);
      if (!paymentRef || paymentRef.length < 4) {
        return { ok: false, message: "شماره پیگیری واریز را وارد کنید (حداقل ۴ کاراکتر)." };
      }
    }

    // جلوگیری از درخواست تکراری در انتظار تأیید
    const existingPending = await db.subscription.findFirst({
      where: { garageId: user.garageId, status: "pending" },
    });
    if (existingPending) {
      return {
        ok: false,
        message: "شما یک درخواست در انتظار تأیید دارید. لطفاً منتظر بررسی مدیر بمانید.",
      };
    }

    // قیمت نهایی با احتساب تخفیف پلن (۰ تا ۹۰ درصد)
    const discount = Math.min(Math.max(plan.discountPercent, 0), 90);
    const finalAmount = Math.max(Math.round((plan.price * (100 - discount)) / 100), 0);

    const now = new Date();
    await db.subscription.create({
      data: {
        garageId: user.garageId,
        planId: plan.id,
        amount: finalAmount,
        startDate: now,
        endDate: now, // تاریخ واقعی هنگام تأیید مدیر تعیین می‌شود
        status: "pending",
        paymentRef,
        wantsDedicatedLink: !!input.wantsLink,
        contractAcceptedAt: now,
      },
    });
    refresh();
    return {
      ok: true,
      message: isFree
        ? "درخواست دوره تستی شما ثبت شد. پس از تأیید مدیر، دسترسی فعال می‌شود."
        : "درخواست اشتراک شما ثبت شد. پس از تأیید واریزی توسط مدیر، دسترسی فعال می‌شود.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت درخواست اشتراک: " + String(error) };
  }
}

function amountFrom(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  if (typeof value === "string") return parseAmount(value);
  return null;
}

function optionalString(value: unknown, maxLen = 500): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  return v.slice(0, maxLen);
}

// ---------- مشتریان ----------

export async function createCustomer(input: {
  fullName: string;
  phone: string;
  address?: string;
  notes?: string;
}): Promise<ActionResult & { id?: string }> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const fullName = optionalString(input.fullName, 120);
    const phone = optionalString(input.phone, 20);
    if (!fullName) return { ok: false, message: "نام و نام خانوادگی را وارد کنید." };
    if (!phone) return { ok: false, message: "شماره تماس را وارد کنید." };

    const created = await db.customer.create({
      data: {
        garageId: user.garageId,
        fullName,
        phone,
        address: optionalString(input.address, 300),
        notes: optionalString(input.notes, 500),
      },
    });
    refresh();
    return { ok: true, message: "مشتری با موفقیت ثبت شد.", id: created.id };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت مشتری: " + String(error) };
  }
}

export async function updateCustomer(input: {
  id: string;
  fullName: string;
  phone: string;
  address?: string;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const existing = await db.customer.findUnique({ where: { id: input.id } });
    if (!existing || existing.garageId !== user.garageId) {
      return { ok: false, message: "مشتری پیدا نشد." };
    }

    const fullName = optionalString(input.fullName, 120);
    const phone = optionalString(input.phone, 20);
    if (!fullName) return { ok: false, message: "نام و نام خانوادگی را وارد کنید." };
    if (!phone) return { ok: false, message: "شماره تماس را وارد کنید." };

    await db.customer.update({
      where: { id: input.id },
      data: {
        fullName,
        phone,
        address: optionalString(input.address, 300),
        notes: optionalString(input.notes, 500),
      },
    });
    refresh();
    return { ok: true, message: "تغییرات مشتری ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش مشتری: " + String(error) };
  }
}

export async function deleteCustomer(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const existing = await db.customer.findUnique({
      where: { id },
      include: { intakes: { take: 1 } },
    });
    if (!existing || existing.garageId !== user.garageId) {
      return { ok: false, message: "مشتری پیدا نشد." };
    }
    if (existing.intakes.length > 0) {
      return { ok: false, message: "این مشتری پذیرش ثبت‌شده دارد و قابل حذف نیست." };
    }
    await db.customer.delete({ where: { id } });
    refresh();
    return { ok: true, message: "مشتری حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف مشتری: " + String(error) };
  }
}

// ---------- خودروها ----------

function vehicleData(input: Record<string, unknown>, garageId: string) {
  const make = optionalString(input.make, 60);
  const model = optionalString(input.model, 60);
  const year = input.year ? Number(input.year) : null;
  const mileage = input.mileage ? Number(input.mileage) : null;
  return {
    garageId,
    make,
    model,
    trim: optionalString(input.trim, 60),
    year: year && Number.isFinite(year) && year > 1300 && year < 2200 ? Math.round(year) : null,
    color: optionalString(input.color, 40),
    plate: normalizePlate(typeof input.plate === "string" ? input.plate : null),
    vin: optionalString(input.vin, 60),
    engineNo: optionalString(input.engineNo, 60),
    fuelType: optionalString(input.fuelType, 30),
    gearbox: optionalString(input.gearbox, 30),
    mileage: mileage && Number.isFinite(mileage) && mileage >= 0 ? Math.round(mileage) : null,
    notes: optionalString(input.notes, 500),
  };
}

export async function createVehicle(input: {
  customerId: string;
  make: string;
  model: string;
  trim?: string;
  year?: number | null;
  color?: string;
  plate?: string;
  vin?: string;
  engineNo?: string;
  fuelType?: string;
  gearbox?: string;
  mileage?: number | null;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const customer = await db.customer.findUnique({ where: { id: input.customerId } });
    if (!customer || customer.garageId !== user.garageId) {
      return { ok: false, message: "مشتری انتخاب‌شده معتبر نیست." };
    }
    const data = vehicleData(input, user.garageId);
    if (!data.make || !data.model) {
      return { ok: false, message: "سازنده و مدل خودرو را وارد کنید." };
    }
    await db.vehicle.create({ data: { ...data, make: data.make, model: data.model, customerId: input.customerId } });
    refresh();
    return { ok: true, message: "خودرو با موفقیت ثبت شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت خودرو: " + String(error) };
  }
}

export async function updateVehicle(input: {
  id: string;
  customerId: string;
  make: string;
  model: string;
  trim?: string;
  year?: number | null;
  color?: string;
  plate?: string;
  vin?: string;
  engineNo?: string;
  fuelType?: string;
  gearbox?: string;
  mileage?: number | null;
  notes?: string;
  customerFullName?: string;
  customerPhone?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const existing = await db.vehicle.findUnique({ where: { id: input.id } });
    if (!existing || existing.garageId !== user.garageId) {
      return { ok: false, message: "خودرو پیدا نشد." };
    }
    const customer = await db.customer.findUnique({ where: { id: input.customerId } });
    if (!customer || customer.garageId !== user.garageId) {
      return { ok: false, message: "مشتری انتخاب‌شده معتبر نیست." };
    }
    const data = vehicleData(input, user.garageId);
    if (!data.make || !data.model) {
      return { ok: false, message: "سازنده و مدل خودرو را وارد کنید." };
    }
    await db.vehicle.update({ where: { id: input.id }, data: { ...data, make: data.make, model: data.model, customerId: input.customerId } });

    // ویرایش نام/شماره مالک (اگر مدیر در فرم تغییرشان داده باشد)
    const newName = optionalString(input.customerFullName, 80);
    const newPhone = optionalString(input.customerPhone, 20);
    if ((newName && newName !== customer.fullName) || (newPhone && newPhone !== customer.phone)) {
      await db.customer.update({
        where: { id: customer.id },
        data: {
          fullName: newName && newName.length >= 3 ? newName : customer.fullName,
          phone: newPhone || customer.phone,
        },
      });
    }
    refresh();
    return { ok: true, message: "تغییرات خودرو ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش خودرو: " + String(error) };
  }
}

export async function deleteVehicle(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const existing = await db.vehicle.findUnique({
      where: { id },
      include: { intakes: { take: 1 } },
    });
    if (!existing || existing.garageId !== user.garageId) {
      return { ok: false, message: "خودرو پیدا نشد." };
    }
    if (existing.intakes.length > 0) {
      return { ok: false, message: "این خودرو پذیرش ثبت‌شده دارد و قابل حذف نیست." };
    }
    await db.vehicle.delete({ where: { id } });
    refresh();
    return { ok: true, message: "خودرو حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف خودرو: " + String(error) };
  }
}

// ---------- پذیرش خودرو ----------

export async function createIntake(input: {
  vehicleId: string;
  problemDesc?: string;
  mileageIn?: number | null;
  receivedAtIso?: string; // تاریخ شمسی دستی پذیرش (خالی = همین حالا)
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const vehicle = await db.vehicle.findUnique({ where: { id: input.vehicleId } });
    if (!vehicle || vehicle.garageId !== user.garageId) {
      return { ok: false, message: "خودرو انتخاب‌شده معتبر نیست." };
    }
    const mileage = input.mileageIn ? Number(input.mileageIn) : null;
    // تاریخ پذیرش دستی: تبدیل شمسی به میلادی؛ ساعت ظهر تا در نمایش تاریخ جابه‌جا نشود
    const receivedAt = input.receivedAtIso
      ? (() => {
          const iso = jalaliToIso(input.receivedAtIso || "");
          return iso ? new Date(iso + "T12:00:00.000Z") : null;
        })()
      : null;
    if (input.receivedAtIso && !receivedAt) {
      return { ok: false, message: "تاریخ پذیرش معتبر نیست (نمونه: 1404/08/01)." };
    }
    await db.intake.create({
      data: {
        garageId: user.garageId,
        customerId: vehicle.customerId,
        vehicleId: vehicle.id,
        status: "PENDING_REVIEW",
        problemDesc: optionalString(input.problemDesc, 1000),
        mileageIn:
          mileage && Number.isFinite(mileage) && mileage >= 0 ? Math.round(mileage) : null,
        ...(receivedAt ? { receivedAt } : {}),
      },
    });
    refresh();
    return { ok: true, message: "پذیرش خودرو با موفقیت ثبت شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت پذیرش: " + String(error) };
  }
}

export async function setIntakeStatus(input: {
  id: string;
  status: string;
  dateIso?: string; // تاریخ شمسی دستی تحویل (فقط برای DELIVERED)
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const intake = await db.intake.findUnique({ where: { id: input.id } });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    if (!INTAKE_STATUSES.includes(input.status)) {
      return { ok: false, message: "وضعیت انتخاب‌شده معتبر نیست." };
    }
    let deliveredAt: Date | null = null;
    if (input.status === "DELIVERED") {
      const iso = input.dateIso ? jalaliToIso(input.dateIso) : null;
      if (input.dateIso && !iso) {
        return { ok: false, message: "تاریخ تحویل معتبر نیست (نمونه: 1404/08/01)." };
      }
      deliveredAt = iso ? new Date(iso + "T12:00:00.000Z") : new Date();
    }
    await db.intake.update({
      where: { id: input.id },
      data: {
        status: input.status,
        deliveredAt,
      },
    });
    // اتصال هوشمند انبار: تحویل خودرو = خروج قطعات از انبار؛ پس‌گرفتن از تحویل = برگشت موجودی
    if (input.status === "DELIVERED" && intake.status !== "DELIVERED") {
      const items = await db.invoiceItem.findMany({ where: { intakeId: intake.id } });
      await applySaleMovements(
        user.garageId,
        intake.id,
        items.map((it) => ({
          id: it.id,
          itemType: it.itemType,
          title: it.title,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          partId: it.partId,
        }))
      );
    } else if (input.status !== "DELIVERED" && intake.status === "DELIVERED") {
      await reverseSaleMovements(intake.id);
    }
    refresh();
    return { ok: true, message: "وضعیت پذیرش به‌روزرسانی شد." };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر وضعیت: " + String(error) };
  }
}

export async function updateIntakeInfo(input: {
  id: string;
  problemDesc?: string;
  diagnosis?: string;
  mileageIn?: number | null;
  mileageOut?: number | null;
  receivedAtIso?: string; // ویرایش دستی تاریخ پذیرش (شمسی)
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const intake = await db.intake.findUnique({ where: { id: input.id } });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    const mileageIn = input.mileageIn ? Number(input.mileageIn) : null;
    const mileageOut = input.mileageOut ? Number(input.mileageOut) : null;
    let receivedAtUpdate: Date | undefined;
    if (input.receivedAtIso !== undefined && input.receivedAtIso.trim() !== "") {
      const iso = jalaliToIso(input.receivedAtIso);
      if (!iso) {
        return { ok: false, message: "تاریخ پذیرش معتبر نیست (نمونه: 1404/08/01)." };
      }
      receivedAtUpdate = new Date(iso + "T12:00:00.000Z");
    }
    await db.intake.update({
      where: { id: input.id },
      data: {
        problemDesc: optionalString(input.problemDesc, 1000),
        diagnosis: optionalString(input.diagnosis, 1000),
        mileageIn:
          mileageIn && Number.isFinite(mileageIn) && mileageIn >= 0 ? Math.round(mileageIn) : null,
        mileageOut:
          mileageOut && Number.isFinite(mileageOut) && mileageOut >= 0 ? Math.round(mileageOut) : null,
        ...(receivedAtUpdate ? { receivedAt: receivedAtUpdate } : {}),
      },
    });
    refresh();
    return { ok: true, message: "اطلاعات پذیرش ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره اطلاعات پذیرش: " + String(error) };
  }
}

// ---------- اقلام فاکتور ----------

export async function addItem(input: {
  intakeId: string;
  itemType: string;
  title: string;
  quantity: number;
  unitPrice: number | string;
  partId?: string | null; // اگر از انبار انتخاب شده باشد — مبنای خروج موجودی هنگام تحویل
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const intake = await db.intake.findUnique({ where: { id: input.intakeId } });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    const title = optionalString(input.title, 120);
    if (!title) return { ok: false, message: "عنوان قلم را وارد کنید." };
    if (!["PART", "SERVICE"].includes(input.itemType)) {
      return { ok: false, message: "نوع قلم معتبر نیست." };
    }
    const qty = Number(input.quantity);
    const price = amountFrom(input.unitPrice);
    if (!Number.isFinite(qty) || qty < 1) {
      return { ok: false, message: "تعداد باید حداقل ۱ باشد." };
    }
    if (price === null) return { ok: false, message: "قیمت واحد معتبر نیست." };

    // اتصال قلم به قطعهٔ انبار: یا با شناسه انتخابی یا با تطبیق عنوان
    let partId: string | null = null;
    if (input.itemType === "PART") {
      const picked = input.partId
        ? await db.part.findFirst({ where: { id: input.partId, garageId: user.garageId } })
        : await db.part.findFirst({
            where: { garageId: user.garageId, title },
          });
      partId =
        picked && (picked.title === title || picked.title.toLowerCase() === title.toLowerCase())
          ? picked.id
          : null;
    }

    await db.invoiceItem.create({
      data: {
        intakeId: intake.id,
        itemType: input.itemType,
        title,
        quantity: Math.round(qty),
        unitPrice: price,
        partId,
      },
    });
    refresh();
    return { ok: true, message: "قلم به فاکتور اضافه شد." };
  } catch (error) {
    return { ok: false, message: "خطا در افزودن قلم: " + String(error) };
  }
}

export async function updateItem(input: {
  id: string;
  itemType: string;
  title: string;
  quantity: number;
  unitPrice: number | string;
  partId?: string | null;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const item = await db.invoiceItem.findUnique({ where: { id: input.id }, include: { intake: true } });
    if (!item || item.intake.garageId !== user.garageId) {
      return { ok: false, message: "قلم پیدا نشد." };
    }
    const title = optionalString(input.title, 120);
    if (!title) return { ok: false, message: "عنوان قلم را وارد کنید." };
    if (!["PART", "SERVICE"].includes(input.itemType)) {
      return { ok: false, message: "نوع قلم معتبر نیست." };
    }
    const qty = Number(input.quantity);
    const price = amountFrom(input.unitPrice);
    if (!Number.isFinite(qty) || qty < 1) {
      return { ok: false, message: "تعداد باید حداقل ۱ باشد." };
    }
    if (price === null) return { ok: false, message: "قیمت واحد معتبر نیست." };

    let partId: string | null = null;
    if (input.itemType === "PART") {
      const picked = input.partId
        ? await db.part.findFirst({ where: { id: input.partId, garageId: user.garageId } })
        : await db.part.findFirst({
            where: { garageId: user.garageId, title },
          });
      partId =
        picked && (picked.title === title || picked.title.toLowerCase() === title.toLowerCase())
          ? picked.id
          : null;
    }

    await db.invoiceItem.update({
      where: { id: item.id },
      data: { itemType: input.itemType, title, quantity: Math.round(qty), unitPrice: price, partId },
    });
    // فاکتور تحویل‌شده = فروش ثبت‌شده؛ موجودی با اصلاح قلم‌ها همگام می‌ماند و تاریخچه حفظ می‌شود
    if (item.intake.status === "DELIVERED") {
      await resyncSaleMovements({ id: item.intake.id, garageId: user.garageId });
    }
    refresh();
    return { ok: true, message: "قلم ویرایش شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش قلم: " + String(error) };
  }
}

export async function deleteItem(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const item = await db.invoiceItem.findUnique({ where: { id }, include: { intake: true } });
    if (!item || item.intake.garageId !== user.garageId) {
      return { ok: false, message: "قلم پیدا نشد." };
    }
    await db.invoiceItem.delete({ where: { id } });
    // برگشت موجودی اگر فاکتور قبلاً تحویل شده و خروجش ثبت شده باشد
    if (item.intake.status === "DELIVERED") {
      await resyncSaleMovements({ id: item.intake.id, garageId: user.garageId });
    }
    refresh();
    return { ok: true, message: "قلم حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف قلم: " + String(error) };
  }
}

// ---------- فاکتور ----------

export async function updateInvoice(input: {
  intakeId: string;
  discount: number | string;
  paidAmount?: number | string; // اختیاری — پرداخت‌ها حالا از مسیر «ثبت پرداخت» ثبت می‌شوند
  invoiceNotes?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const intake = await db.intake.findUnique({
      where: { id: input.intakeId },
      include: { items: true },
    });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    const discount = amountFrom(input.discount);
    if (discount === null) {
      return { ok: false, message: "مبلغ تخفیف معتبر نیست." };
    }
    const itemsTotal = intake.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const payable = Math.max(itemsTotal - discount, 0);
    // اگر مبلغ پرداخت مستقیم فرستاده شد (سازگاری با نسخه‌های قبل) اعتبارسنجی و اعمال می‌شود
    const paid = input.paidAmount === undefined ? null : amountFrom(input.paidAmount);
    if (input.paidAmount !== undefined && paid === null) {
      return { ok: false, message: "مبلغ پرداخت‌شده معتبر نیست." };
    }
    if (paid !== null && paid > payable) {
      return { ok: false, message: "مبلغ پرداخت‌شده نمی‌تواند از مبلغ قابل پرداخت بیشتر باشد." };
    }
    await db.intake.update({
      where: { id: intake.id },
      data: {
        discount,
        ...(paid !== null ? { paidAmount: paid } : {}),
        invoiceNotes: optionalString(input.invoiceNotes, 500),
      },
    });
    refresh();
    return { ok: true, message: "فاکتور به‌روزرسانی شد." };
  } catch (error) {
    return { ok: false, message: "خطا در به‌روزرسانی فاکتور: " + String(error) };
  }
}

/** ثبت پرداخت جزئی فاکتور — هر پرداخت در تاریخچه ثبت و مانده به‌روزرسانی می‌شود */
export async function addIntakePayment(input: {
  intakeId: string;
  amount: number | string;
  note?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };

    const intake = await db.intake.findUnique({
      where: { id: input.intakeId },
      include: { items: true },
    });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    const amount = amountFrom(input.amount);
    if (amount === null || amount <= 0) {
      return { ok: false, message: "مبلغ پرداخت را درست وارد کنید." };
    }
    const itemsTotal = intake.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const payable = Math.max(itemsTotal - intake.discount, 0);
    const remaining = Math.max(payable - intake.paidAmount, 0);
    if (amount > remaining) {
      return {
        ok: false,
        message: `مبلغ بیشتر از مانده فاکتور است (مانده: ${remaining.toLocaleString("fa-IR")} تومان).`,
      };
    }
    await db.$transaction([
      db.intakePayment.create({
        data: {
          intakeId: intake.id,
          amount,
          note: optionalString(input.note, 120),
        },
      }),
      db.intake.update({
        where: { id: intake.id },
        data: { paidAmount: { increment: amount } },
      }),
    ]);
    refresh();
    const leftAfter = Math.max(remaining - amount, 0);
    return {
      ok: true,
      message:
        leftAfter > 0
          ? `پرداخت ثبت شد — مانده جدید: ${leftAfter.toLocaleString("fa-IR")} تومان.`
          : "پرداخت ثبت شد — فاکتور کامل تسویه شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت پرداخت: " + String(error) };
  }
}

// ---------- مدیریت رزروهای مشتریان (سمت تعمیرگاه) ----------

async function requireBooking(garageId: string, bookingId: string) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { portalAccount: { select: { fullName: true, phone: true } } },
  });
  if (!booking || booking.garageId !== garageId) return null;
  return booking;
}

export async function confirmBooking(
  bookingId: string,
  message?: string
): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const booking = await requireBooking(user.garageId, bookingId);
    if (!booking) return { ok: false, message: "رزرو پیدا نشد." };
    if (booking.status !== "PENDING") {
      return { ok: false, message: "فقط رزروهای در انتظار تأیید قابل تأیید هستند." };
    }
    await db.booking.update({
      where: { id: bookingId },
      data: { status: "CONFIRMED", garageReply: optionalString(message, 300) },
    });
    refresh();
    return { ok: true, message: "رزرو تأیید شد." + (message ? " پیام شما برای مشتری ثبت شد." : "") };
  } catch (error) {
    return { ok: false, message: "خطا در تأیید رزرو: " + String(error) };
  }
}

export async function rejectBooking(
  bookingId: string,
  reason?: string
): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const booking = await requireBooking(user.garageId, bookingId);
    if (!booking) return { ok: false, message: "رزرو پیدا نشد." };
    if (!["PENDING", "CONFIRMED"].includes(booking.status)) {
      return { ok: false, message: "این رزرو قابل رد کردن نیست." };
    }
    const reasonText = optionalString(reason, 300);
    if (!reasonText) {
      return { ok: false, message: "دلیل رد شدن را برای مشتری بنویسید." };
    }
    await db.booking.update({
      where: { id: bookingId },
      data: { status: "REJECTED", rejectReason: reasonText },
    });
    refresh();
    return { ok: true, message: "رزرو رد شد. دلیل برای مشتری نمایش داده می‌شود." };
  } catch (error) {
    return { ok: false, message: "خطا در رد رزرو: " + String(error) };
  }
}

/** تبدیل رزرو تأییدشده به پذیرش خودرو — ساخت/یافتن مشتری و خودرو بر اساس شماره موبایل مشتری */
export async function convertBookingToIntake(bookingId: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const garageId = user.garageId;
    const booking = await requireBooking(garageId, bookingId);
    if (!booking) return { ok: false, message: "رزرو پیدا نشد." };
    if (!["PENDING", "CONFIRMED"].includes(booking.status)) {
      return { ok: false, message: "این رزرو قابل تبدیل به پذیرش نیست." };
    }
    if (booking.intakeId) return { ok: false, message: "این رزرو قبلاً به پذیرش تبدیل شده است." };

    // مشتری: با شماره موبایل حساب پورتال پیدا یا ساخته می‌شود
    let customer = await db.customer.findFirst({
      where: { garageId, phone: booking.portalAccount.phone },
    });
    if (!customer) {
      customer = await db.customer.create({
        data: {
          garageId,
          fullName: booking.portalAccount.fullName,
          phone: booking.portalAccount.phone,
        },
      });
    }

    // خودرو: اگر رزرو به خودروی همین تعمیرگاه لینک باشد از همان استفاده می‌شود
    let vehicleId = booking.vehicleId;
    if (vehicleId) {
      const linked = await db.vehicle.findUnique({ where: { id: vehicleId } });
      if (!linked || linked.garageId !== garageId || linked.customerId !== customer.id) {
        vehicleId = null;
      }
    }
    if (!vehicleId) {
      // خودروی همان تعمیرگاه با همان پلاک یا ساخت رکورد جدید (تطبیق با نرمال‌سازی پلاک)
      let existing: { id: string } | null = null;
      if (booking.vehiclePlate) {
        const exact = await db.vehicle.findFirst({ where: { garageId, plate: booking.vehiclePlate } });
        if (exact) {
          existing = exact;
        } else {
          const all = await db.vehicle.findMany({ where: { garageId, plate: { not: null } }, select: { id: true, plate: true } });
          const key = normalizePlate(booking.vehiclePlate)?.replace(/\s+/g, "");
          const hit = all.find((v) => normalizePlate(v.plate)?.replace(/\s+/g, "") === key);
          existing = hit ?? null;
        }
      }
      if (existing) {
        vehicleId = existing.id;
      } else {
        const created = await db.vehicle.create({
          data: {
            garageId,
            customerId: customer.id,
            make: booking.vehicleMake ?? "نامشخص",
            model: booking.vehicleModel ?? "نامشخص",
            plate: normalizePlate(booking.vehiclePlate),
          },
        });
        vehicleId = created.id;
      }
    }

    const intake = await db.intake.create({
      data: {
        garageId,
        customerId: customer.id,
        vehicleId,
        status: "PENDING_REVIEW",
        problemDesc: booking.problem,
      },
    });
    await db.booking.update({
      where: { id: bookingId },
      data: { status: "CONVERTED", intakeId: intake.id },
    });
    refresh();
    return { ok: true, message: "پذیرش خودرو از روی رزرو ساخته شد." };
  } catch (error) {
    return { ok: false, message: "خطا در تبدیل رزرو به پذیرش: " + String(error) };
  }
}

// ---------- عکس‌های پذیرش (سمت تعمیرگاه) ----------

export async function uploadPhotos(
  intakeId: string,
  photos: { data: string; thumb: string; mime: string; caption?: string }[]
): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const intake = await db.intake.findUnique({ where: { id: intakeId } });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    if (!Array.isArray(photos) || photos.length === 0) {
      return { ok: false, message: "عکسی برای بارگذاری انتخاب نشده است." };
    }
    if (photos.length > 10) return { ok: false, message: "حداکثر ۱۰ عکس در هر بار." };
    for (const p of photos) {
      if (!p || typeof p.data !== "string" || typeof p.thumb !== "string") {
        return { ok: false, message: "داده عکس معتبر نیست." };
      }
      if (!["image/jpeg", "image/png", "image/webp", "image/svg+xml"].includes(p.mime)) {
        return { ok: false, message: "قالب عکس پشتیبانی نمی‌شود." };
      }
      if (p.data.length > 2_200_000) {
        return { ok: false, message: "حجم یکی از عکس‌ها بیش از حد مجاز است." };
      }
    }
    await db.photo.createMany({
      data: photos.map((p) => ({
        intakeId,
        mime: p.mime,
        data: p.data,
        thumb: p.thumb,
        caption: (p.caption || "").trim().slice(0, 120) || null,
      })),
    });
    refresh();
    return { ok: true, message: `${photos.length.toLocaleString("fa-IR")} عکس ذخیره شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در بارگذاری عکس: " + String(error) };
  }
}

export async function deletePhoto(photoId: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const photo = await db.photo.findUnique({
      where: { id: photoId },
      include: { intake: { select: { garageId: true } } },
    });
    if (!photo || photo.intake.garageId !== user.garageId) {
      return { ok: false, message: "عکس پیدا نشد." };
    }
    await db.photo.delete({ where: { id: photoId } });
    refresh();
    return { ok: true, message: "عکس حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف عکس: " + String(error) };
  }
}

// ---------- فایل‌های PDF فاکتور (سمت تعمیرگاه) ----------

const MAX_PDF_BYTES = 8 * 1024 * 1024; // حداکثر ۸ مگابایت برای هر فایل
const MAX_FILES_PER_INTAKE = 10;

/** تشخیص PDF واقعی: امضای %PDF- در ابتدای base64 (JVBERi) */
function isPdfBase64(data: string): boolean {
  return data.slice(0, 60).replace(/\s/g, "").startsWith("JVBERi");
}

export async function uploadInvoiceFiles(
  intakeId: string,
  files: { name: string; size: number; data: string }[]
): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const intake = await db.intake.findUnique({
      where: { id: intakeId },
      include: { invoiceFiles: { select: { id: true } } },
    });
    if (!intake || intake.garageId !== user.garageId) {
      return { ok: false, message: "پذیرش پیدا نشد." };
    }
    if (!Array.isArray(files) || files.length === 0) {
      return { ok: false, message: "فایلی انتخاب نشده است." };
    }
    if (intake.invoiceFiles.length + files.length > MAX_FILES_PER_INTAKE) {
      return { ok: false, message: `حداکثر ${MAX_FILES_PER_INTAKE.toLocaleString("fa-IR")} فایل برای هر پذیرش مجاز است.` };
    }
    const rows: { intakeId: string; fileName: string; size: number; data: string }[] = [];
    for (const f of files) {
      if (!f || typeof f.data !== "string" || !f.data) {
        return { ok: false, message: "داده فایل معتبر نیست." };
      }
      const name = (f.name || "فاکتور.pdf").trim().slice(0, 150) || "فاکتور.pdf";
      if (!name.toLowerCase().endsWith(".pdf")) {
        return { ok: false, message: `«${name}» فایل PDF نیست. فقط فایل PDF مجاز است.` };
      }
      if (!isPdfBase64(f.data)) {
        return { ok: false, message: `محتوای «${name}» معتبر PDF نیست.` };
      }
      const bytes = Math.floor(f.data.length * 0.75);
      if (bytes > MAX_PDF_BYTES) {
        return { ok: false, message: `حجم «${name}» بیش از ۸ مگابایت است.` };
      }
      rows.push({
        intakeId,
        fileName: name,
        size: Number.isFinite(f.size) && f.size > 0 ? Math.round(f.size) : bytes,
        data: f.data,
      });
    }
    await db.invoiceFile.createMany({ data: rows });
    refresh();
    return { ok: true, message: `${rows.length.toLocaleString("fa-IR")} فایل PDF فاکتور ذخیره شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در بارگذاری فایل فاکتور: " + String(error) };
  }
}

export async function deleteInvoiceFile(fileId: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const file = await db.invoiceFile.findUnique({
      where: { id: fileId },
      include: { intake: { select: { garageId: true } } },
    });
    if (!file || file.intake.garageId !== user.garageId) {
      return { ok: false, message: "فایل پیدا نشد." };
    }
    await db.invoiceFile.delete({ where: { id: fileId } });
    refresh();
    return { ok: true, message: "فایل فاکتور حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف فایل فاکتور: " + String(error) };
  }
}

// ---------- انبار قطعات و خدمات ----------

function parsePartInput(input: { title: string; kind: string; unitPrice: number | string }) {
  const title = optionalString(input.title, 120);
  const kind = ["PART", "SERVICE"].includes(input.kind) ? input.kind : "PART";
  const price = amountFrom(input.unitPrice);
  return { title, kind, price };
}

export async function createPart(input: {
  title: string;
  kind: string;
  unitPrice: number | string;
  note?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const { title, kind, price } = parsePartInput(input);
    if (!title) return { ok: false, message: "نام قطعه/خدمت را وارد کنید." };
    if (price === null) return { ok: false, message: "قیمت معتبر نیست." };
    await db.part.create({
      data: {
        garageId: user.garageId,
        title,
        kind,
        unitPrice: price,
        note: optionalString(input.note, 200),
      },
    });
    refresh();
    return { ok: true, message: "به انبار قطعات اضافه شد." };
  } catch (error) {
    return { ok: false, message: "خطا در افزودن قطعه: " + String(error) };
  }
}

export async function updatePart(input: {
  id: string;
  title: string;
  kind: string;
  unitPrice: number | string;
  note?: string;
  minStock?: number | string; // حد هشدار کمبود موجودی
  buyPrice?: number | string | null; // آخرین قیمت خرید
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const part = await db.part.findUnique({ where: { id: input.id } });
    if (!part || part.garageId !== user.garageId) return { ok: false, message: "قطعه پیدا نشد." };
    const { title, kind, price } = parsePartInput(input);
    if (!title) return { ok: false, message: "نام قطعه/خدمت را وارد کنید." };
    if (price === null) return { ok: false, message: "قیمت معتبر نیست." };
    const minStock = input.minStock === undefined || input.minStock === "" ? part.minStock : Math.max(Math.round(Number(input.minStock) || 0), 0);
    const buyPrice =
      input.buyPrice === undefined ? part.buyPrice : input.buyPrice === null || input.buyPrice === "" ? null : Math.max(Math.round(Number(input.buyPrice) || 0), 0);
    await db.part.update({
      where: { id: part.id },
      data: {
        title,
        kind,
        unitPrice: price,
        note: optionalString(input.note, 200),
        minStock,
        ...(buyPrice !== undefined ? { buyPrice } : {}),
      },
    });
    refresh();
    return { ok: true, message: "قطعه به‌روزرسانی شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ویرایش قطعه: " + String(error) };
  }
}

export async function deletePart(id: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const part = await db.part.findUnique({ where: { id } });
    if (!part || part.garageId !== user.garageId) return { ok: false, message: "قطعه پیدا نشد." };
    await db.part.delete({ where: { id } });
    refresh();
    return { ok: true, message: "قطعه از انبار حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف قطعه: " + String(error) };
  }
}

// ---------- تنظیمات تعمیرگاه (پروفایل، لوگو، فاکتور، پشتیبانی) ----------

async function ensureGarageSettings(garageId: string) {
  const existing = await db.garageSettings.findUnique({ where: { garageId } });
  if (existing) return existing;
  return db.garageSettings.create({ data: { garageId } });
}

export async function saveGarageProfile(input: {
  name: string;
  ownerName?: string;
  phone?: string;
  address?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") {
      return { ok: false, message: "فقط مدیر تعمیرگاه می‌تواند پروفایل را ویرایش کند." };
    }
    const name = optionalString(input.name, 120);
    if (!name) return { ok: false, message: "نام تعمیرگاه الزامی است." };
    await db.garage.update({
      where: { id: user.garageId },
      data: {
        name,
        ownerName: optionalString(input.ownerName, 120),
        phone: optionalString(input.phone, 20),
        address: optionalString(input.address, 300),
      },
    });
    refresh();
    return { ok: true, message: "پروفایل تعمیرگاه ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره پروفایل: " + String(error) };
  }
}

export async function saveGarageLogo(input: { dataUrl: string }): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") {
      return { ok: false, message: "فقط مدیر تعمیرگاه می‌تواند لوگو را تغییر دهد." };
    }
    await ensureGarageSettings(user.garageId);
    const raw = (input.dataUrl ?? "").trim();
    if (!raw) {
      // مقدار خالی = حذف لوگو
      await db.garageSettings.update({ where: { garageId: user.garageId }, data: { logoData: null, logoMime: null } });
      refresh();
      return { ok: true, message: "لوگو حذف شد." };
    }
    const match = raw.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
    if (!match) return { ok: false, message: "فایل باید تصویر PNG یا JPG باشد." };
    const [, mime, data] = match;
    if (data.length > 1_400_000) {
      return { ok: false, message: "حجم لوگو زیاد است — تصویر کوچک‌تری انتخاب کنید (حدود ۱ مگابایت)." };
    }
    await db.garageSettings.update({
      where: { garageId: user.garageId },
      data: { logoData: data, logoMime: mime },
    });
    refresh();
    return { ok: true, message: "لوگو ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره لوگو: " + String(error) };
  }
}

export async function saveGarageInvoiceSettings(input: { invoiceFooter?: string }): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") return { ok: false, message: "فقط مدیر تعمیرگاه دسترسی دارد." };
    await ensureGarageSettings(user.garageId);
    await db.garageSettings.update({
      where: { garageId: user.garageId },
      data: { invoiceFooter: optionalString(input.invoiceFooter, 500) },
    });
    refresh();
    return { ok: true, message: "تنظیمات فاکتور ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره تنظیمات فاکتور: " + String(error) };
  }
}

export async function saveGarageSupportInfo(input: {
  supportPhone?: string;
  supportText?: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") return { ok: false, message: "فقط مدیر تعمیرگاه دسترسی دارد." };
    await ensureGarageSettings(user.garageId);
    await db.garageSettings.update({
      where: { garageId: user.garageId },
      data: {
        supportPhone: optionalString(input.supportPhone, 20),
        supportText: optionalString(input.supportText, 1000),
      },
    });
    refresh();
    return { ok: true, message: "اطلاعات پشتیبانی ذخیره شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ذخیره اطلاعات پشتیبانی: " + String(error) };
  }
}

// ---------- کارمندان تعمیرگاه (مدیریت حساب‌ها) ----------

export async function createGarageStaffUser(input: {
  username: string;
  password: string;
  fullName: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") {
      return { ok: false, message: "فقط مدیر تعمیرگاه می‌تواند کارمند ثبت کند." };
    }
    const username = toLatinDigits((input.username ?? "").trim().toLowerCase());
    const fullName = optionalString(input.fullName, 120);
    const password = (input.password ?? "").trim();
    if (!username || !/^[a-z0-9_.-]{3,32}$/.test(username)) {
      return { ok: false, message: "نام کاربری باید ۳ تا ۳۲ کاراکتر انگلیسی/عدد/نقطه باشد." };
    }
    if (!fullName) return { ok: false, message: "نام و نام خانوادگی کارمند را وارد کنید." };
    if (password.length < 6) return { ok: false, message: "رمز عبور حداقل ۶ کاراکتر باشد." };
    const taken = await db.user.findUnique({ where: { username } });
    if (taken) return { ok: false, message: "این نام کاربری قبلاً ثبت شده است." };
    await db.user.create({
      data: {
        username,
        password: hashPassword(password),
        fullName,
        role: "STAFF",
        garageId: user.garageId,
      },
    });
    refresh();
    return { ok: true, message: `کارمند «${fullName}» ثبت شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در ثبت کارمند: " + String(error) };
  }
}

export async function deleteGarageStaffUser(userId: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") return { ok: false, message: "فقط مدیر تعمیرگاه دسترسی دارد." };
    const target = await db.user.findUnique({ where: { id: userId } });
    if (!target || target.garageId !== user.garageId) return { ok: false, message: "کارمند پیدا نشد." };
    if (target.id === user.id) return { ok: false, message: "حساب خودتان قابل حذف نیست." };
    if (target.role !== "STAFF") return { ok: false, message: "فقط حساب کارمندان از این بخش حذف می‌شود." };
    await db.user.delete({ where: { id: target.id } });
    refresh();
    return { ok: true, message: `حساب «${target.fullName}» حذف شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در حذف کارمند: " + String(error) };
  }
}

export async function resetGarageStaffPassword(input: {
  userId: string;
  password: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") return { ok: false, message: "فقط مدیر تعمیرگاه دسترسی دارد." };
    const target = await db.user.findUnique({ where: { id: input.userId } });
    if (!target || target.garageId !== user.garageId) return { ok: false, message: "کارمند پیدا نشد." };
    const password = (input.password ?? "").trim();
    if (password.length < 6) return { ok: false, message: "رمز عبور حداقل ۶ کاراکتر باشد." };
    await db.user.update({ where: { id: target.id }, data: { password: hashPassword(password) } });
    // امنیت: با عوض‌شدن رمز، همهٔ نشست‌های فعال آن کاربر بسته می‌شود
    const closed = await revokeAllSessionsOfUser(target.id);
    refresh();
    return {
      ok: true,
      message:
        `رمز «${target.fullName}» عوض شد.` +
        (closed > 0 ? ` ${closed.toLocaleString("fa-IR")} نشست فعال او هم بسته شد.` : ""),
    };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر رمز: " + String(error) };
  }
}

// ---------- حذف پذیرش و اشتراک‌گذاری فاکتور با مشتری ----------

export async function deleteIntake(intakeId: string): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const intake = await db.intake.findUnique({ where: { id: intakeId } });
    if (!intake || intake.garageId !== user.garageId) return { ok: false, message: "پذیرش پیدا نشد." };
    // رزروهای متصل به این پذیرش فقط لینک‌شان پاک می‌شود (خود رزرو می‌ماند)
    await db.booking.updateMany({ where: { intakeId }, data: { intakeId: null } });
    // اگر فاکتور تحویل شده بود، خروج قطعاتش از انبار برگردانده می‌شود
    if (intake.status === "DELIVERED") {
      await reverseSaleMovements(intake.id);
    }
    // اقلام، عکس‌ها و فایل‌های PDF با Cascade حذف می‌شوند
    await db.intake.delete({ where: { id: intakeId } });
    refresh();
    return { ok: true, message: "پذیرش و همه اطلاعات وابسته به آن حذف شد." };
  } catch (error) {
    return { ok: false, message: "خطا در حذف پذیرش: " + String(error) };
  }
}

export async function toggleShareInvoice(input: {
  intakeId: string;
  share: boolean;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const intake = await db.intake.findUnique({ where: { id: input.intakeId } });
    if (!intake || intake.garageId !== user.garageId) return { ok: false, message: "پذیرش پیدا نشد." };
    await db.intake.update({
      where: { id: intake.id },
      data: { shareInvoice: !!input.share },
    });
    refresh();
    return {
      ok: true,
      message: input.share
        ? "فاکتور برای مشتری در پورتال نمایش داده می‌شود."
        : "نمایش فاکتور برای مشتری خاموش شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در تغییر اشتراک فاکتور: " + String(error) };
  }
}

// ---------- پشتیبانی تعمیرگاه با مدیر کل سیستم ----------

export async function sendGarageSupportMessage(input: { body: string }): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const body = optionalString(input.body, 2000);
    if (!body) return { ok: false, message: "متن پیام را بنویسید." };
    await db.platformTicket.create({
      data: { garageId: user.garageId, sender: "garage", body },
    });
    refresh();
    return { ok: true, message: "پیام شما برای مدیر سیستم ارسال شد." };
  } catch (error) {
    return { ok: false, message: "خطا در ارسال پیام: " + String(error) };
  }
}

/** پاسخ تعمیرگاه در گفت‌وگوی پشتیبانی با مشتری */
export async function sendGarageThreadReply(input: {
  threadId: string;
  body: string;
}): Promise<ActionResult> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const body = optionalString(input.body, 1000);
    if (!body) return { ok: false, message: "متن پیام را بنویسید." };
    const thread = await db.supportThread.findUnique({
      where: { id: input.threadId },
      include: { portalAccount: { select: { fullName: true } } },
    });
    if (!thread || thread.garageId !== user.garageId) {
      return { ok: false, message: "گفت‌وگو پیدا نشد." };
    }
    await db.supportMessage.create({
      data: { threadId: thread.id, sender: "garage", body },
    });
    await db.supportThread.update({ where: { id: thread.id }, data: { lastAt: new Date() } });
    refresh();
    return { ok: true, message: `پاسخ شما به «${thread.portalAccount.fullName}» ارسال شد.` };
  } catch (error) {
    return { ok: false, message: "خطا در ارسال پاسخ: " + String(error) };
  }
}

// ---------- همگام‌سازی نسخهٔ ویندوزی/آفلاین (ارتقای ۱۰) ----------

function maskKey(key: string | null): string | null {
  if (!key) return null;
  return key.slice(0, 8) + "…" + key.slice(-4);
}

async function syncBaseUrl(): Promise<string | null> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
    return host ? `${proto}://${host}` : null;
  } catch {
    return null;
  }
}

/** اطلاعات کلید همگام‌سازی — کلید کامل هرگز برگردانده نمی‌شود (فقط ماسک‌شده) */
export async function getSyncKeyInfo(): Promise<
  ActionResult & { hasKey?: boolean; maskedKey?: string | null; baseUrl?: string | null }
> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    const garage = await db.garage.findUnique({
      where: { id: user.garageId },
      select: { syncKey: true },
    });
    return {
      ok: true,
      hasKey: !!garage?.syncKey,
      maskedKey: maskKey(garage?.syncKey ?? null),
      baseUrl: await syncBaseUrl(),
    };
  } catch (error) {
    return { ok: false, message: "خطا در دریافت وضعیت همگام‌سازی: " + String(error) };
  }
}

/**
 * ساخت/تجدید کلید همگام‌سازی — کلید جدید فقط همین یک‌بار کامل نشان داده می‌شود.
 * کلید قبلی باطل می‌شود؛ نسخهٔ ویندوزی باید با کلید جدید تنظیم شود.
 */
export async function regenerateSyncKey(): Promise<
  ActionResult & { key?: string; maskedKey?: string | null; baseUrl?: string | null }
> {
  try {
    const user = await requireGarageUser();
    if (!user || !user.garageId) return { ok: false, message: "دسترسی غیرمجاز." };
    if (user.role !== "GARAGE_ADMIN") return { ok: false, message: "فقط مدیر تعمیرگاه دسترسی دارد." };
    const key = randomBytes(24).toString("hex");
    await db.garage.update({ where: { id: user.garageId }, data: { syncKey: key } });
    refresh();
    return {
      ok: true,
      key,
      maskedKey: maskKey(key),
      baseUrl: await syncBaseUrl(),
      message: "کلید همگام‌سازی ساخته شد.",
    };
  } catch (error) {
    return { ok: false, message: "خطا در ساخت کلید: " + String(error) };
  }
}
