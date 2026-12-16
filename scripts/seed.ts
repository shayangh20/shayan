/**
 * داده اولیه GarageOS
 * اجرا: bun scripts/seed.ts
 */
import { PrismaClient } from "@prisma/client";
import { createHmac } from "crypto";

const db = new PrismaClient();
const SECRET = "garageos-local-secret-1404";
const hash = (pw: string) => createHmac("sha256", SECRET).update(pw).digest("hex");

function iso(offsetDays: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

async function main() {
  console.log("پاک‌سازی داده‌های قبلی...");
  await db.photo.deleteMany();
  await db.booking.deleteMany();
  await db.portalAccount.deleteMany();
  await db.invoiceItem.deleteMany();
  await db.intake.deleteMany();
  await db.payment.deleteMany();
  await db.subscription.deleteMany();
  await db.subscriptionPlan.deleteMany();
  await db.vehicle.deleteMany();
  await db.customer.deleteMany();
  await db.user.deleteMany();
  await db.garage.deleteMany();

  console.log("ایجاد پلن‌های اشتراک...");
  const monthly = await db.subscriptionPlan.create({
    data: { title: "ماهانه", durationMonths: 1, price: 7_000_000, isActive: true },
  });
  const quarterly = await db.subscriptionPlan.create({
    data: { title: "سه‌ماهه", durationMonths: 3, price: 21_000_000, isActive: true },
  });
  const semi = await db.subscriptionPlan.create({
    data: { title: "شش‌ماهه", durationMonths: 6, price: 42_000_000, isActive: true },
  });
  await db.subscriptionPlan.create({
    data: { title: "سالانه", durationMonths: 12, price: 84_000_000, isActive: true },
  });

  console.log("ایجاد تعمیرگاه‌ها...");
  const renault = await db.garage.create({
    data: {
      name: "تعمیرگاه تخصصی رنو پارس",
      ownerName: "مهدی رضایی",
      phone: "02155443322",
      address: "تهران، خیابان امیرکبیر، پلاک ۱۲۰",
    },
  });
  const tehranSouth = await db.garage.create({
    data: {
      name: "تعمیرگاه مرکزی تهران‌جنوب",
      ownerName: "علی محمدی",
      phone: "02177889900",
      address: "تهران، جاده قدیم ساوه، کیلومتر ۵",
    },
  });
  const kian = await db.garage.create({
    data: {
      name: "خدمات خودرو کیان",
      ownerName: "رضا کیانی",
      phone: "03133445566",
      address: "اصفهان، خیابان بزرگمهر شرقی",
    },
  });

  console.log("ایجاد کاربران...");
  await db.user.create({
    data: {
      username: "admin",
      password: hash("admin123"),
      fullName: "مدیر کل سیستم",
      role: "SUPER_ADMIN",
    },
  });
  await db.user.create({
    data: {
      username: "garage",
      password: hash("garage123"),
      fullName: "مهدی رضایی",
      role: "GARAGE_ADMIN",
      garageId: renault.id,
    },
  });
  await db.user.create({
    data: {
      username: "staff",
      password: hash("staff123"),
      fullName: "حسین کریمی",
      role: "STAFF",
      garageId: renault.id,
    },
  });
  await db.user.create({
    data: {
      username: "tehransouth",
      password: hash("ts123456"),
      fullName: "علی محمدی",
      role: "GARAGE_ADMIN",
      garageId: tehranSouth.id,
    },
  });

  console.log("ثبت اشتراک‌ها (شامل زنجیره تمدید)...");
  // رنو پارس: اشتراک قبلی (منقضی) → تمدید شده به شش‌ماهه فعال
  const renaultOldSub = await db.subscription.create({
    data: {
      garageId: renault.id,
      planId: quarterly.id,
      amount: 21_000_000,
      startDate: iso(-100),
      endDate: iso(-10),
      status: "expired",
    },
  });
  await db.payment.create({
    data: {
      garageId: renault.id,
      subscriptionId: renaultOldSub.id,
      amount: 21_000_000,
      method: "manual",
      status: "paid",
      note: "ثبت اشتراک جدید",
      paidAt: iso(-100),
    },
  });
  const renaultNewSub = await db.subscription.create({
    data: {
      garageId: renault.id,
      planId: semi.id,
      amount: 42_000_000,
      startDate: iso(-10),
      endDate: iso(170),
      status: "active",
      renewedFromId: renaultOldSub.id,
    },
  });
  await db.payment.create({
    data: {
      garageId: renault.id,
      subscriptionId: renaultNewSub.id,
      amount: 42_000_000,
      method: "manual",
      status: "paid",
      note: "پرداخت تمدید اشتراک",
      paidAt: iso(-10),
    },
  });

  // تهران‌جنوب: فعال اما نزدیک انقضا (برای نمایش هشدار داشبورد)
  const tsSub = await db.subscription.create({
    data: {
      garageId: tehranSouth.id,
      planId: monthly.id,
      amount: 7_000_000,
      startDate: iso(-25),
      endDate: iso(5),
      status: "active",
    },
  });
  await db.payment.create({
    data: {
      garageId: tehranSouth.id,
      subscriptionId: tsSub.id,
      amount: 7_000_000,
      method: "cash",
      status: "paid",
      note: "ثبت اشتراک جدید",
      paidAt: iso(-25),
    },
  });

  // کیان: درخواست خرید پلن از سمت تعمیرگاه (در انتظار تأیید مدیر + قرارداد امضا شده)
  await db.subscription.create({
    data: {
      garageId: kian.id,
      planId: quarterly.id,
      amount: 21_000_000,
      startDate: iso(-3),
      endDate: iso(87),
      status: "pending",
      paymentRef: "845123",
      contractAcceptedAt: iso(-3),
    },
  });

  // البرز: تعمیرگاه تازه‌وارد بدون اشتراک (پنل قفل — برای نمایش درخواست خرید)
  const alborz = await db.garage.create({
    data: {
      name: "تعمیرگاه تخصصی البرز",
      ownerName: "حامد صالحی",
      phone: "02634567890",
      address: "کرج، عظیمیه، بلوار طالقانی",
    },
  });
  await db.user.create({
    data: {
      username: "alborz",
      password: hash("alborz123"),
      fullName: "حامد صالحی",
      role: "GARAGE_ADMIN",
      garageId: alborz.id,
    },
  });

  // اطلاعات واریز اشتراک (نمایش به تعمیرگاه‌ها در فرم خرید)
  await db.setting.upsert({
    where: { key: "payment_info" },
    create: {
      key: "payment_info",
      value:
        "شماره کارت: 6037-9912-3456-7890 به نام شرکت GarageOS\nبانک ملی — شبا: IR000120000000001234567890\nمبلغ پلن انتخابی را واریز کنید و شماره پیگیری تراکنش را در همین فرم وارد کنید.\nپشتیبانی: 021-91000000",
    },
    update: {},
  });

  console.log("ثبت مشتریان و خودروهای تعمیرگاه رنو پارس...");
  const c1 = await db.customer.create({
    data: {
      garageId: renault.id,
      fullName: "امیر حسینی",
      phone: "09121234567",
      address: "تهران، سعادت‌آباد",
    },
  });
  const c2 = await db.customer.create({
    data: {
      garageId: renault.id,
      fullName: "سارا احمدی",
      phone: "09351112233",
      address: "تهران، پونک",
    },
  });
  const c3 = await db.customer.create({
    data: {
      garageId: renault.id,
      fullName: "بابک صادقی",
      phone: "09194445566",
    },
  });

  const v1 = await db.vehicle.create({
    data: {
      garageId: renault.id,
      customerId: c1.id,
      make: "رنو",
      model: "ال۹۰",
      trim: "E2",
      year: 1402,
      color: "سفید",
      plate: "12 ب 345 ایران 22",
      vin: "VF1LBAF0548123456",
      engineNo: "K4M746F12345",
      fuelType: "بنزینی",
      gearbox: "دستی",
      mileage: 68000,
    },
  });
  const v2 = await db.vehicle.create({
    data: {
      garageId: renault.id,
      customerId: c1.id,
      make: "رنو",
      model: "ساندرو",
      trim: "Stepway",
      year: 1401,
      color: "نقره‌ای",
      plate: "34 ج 987 ایران 55",
      fuelType: "دوگانه‌سوز",
      gearbox: "اتوماتیک",
      mileage: 95000,
    },
  });
  const v3 = await db.vehicle.create({
    data: {
      garageId: renault.id,
      customerId: c2.id,
      make: "رنو",
      model: "پارس تندر",
      trim: "ELX",
      year: 1400,
      color: "طوسی",
      plate: "77 د 456 ایران 11",
      fuelType: "بنزینی",
      gearbox: "دستی",
      mileage: 120000,
    },
  });
  const v4 = await db.vehicle.create({
    data: {
      garageId: renault.id,
      customerId: c3.id,
      make: "رنو",
      model: "مگان",
      year: 1399,
      color: "مشکی",
      plate: "45 س 678 ایران 88",
      fuelType: "بنزینی",
      gearbox: "اتوماتیک",
      mileage: 150000,
    },
  });

  console.log("ثبت پذیرش‌ها و فاکتورها...");
  // پذیرش در حال تعمیر با اقلام
  const i1 = await db.intake.create({
    data: {
      garageId: renault.id,
      customerId: c1.id,
      vehicleId: v1.id,
      status: "REPAIRING",
      problemDesc: "صدای تق‌تق از جلوی خودرو هنگام دور زدن و لرزش فرمان در سرعت بالا",
      diagnosis: "تعویض سیبک فرمان جلو چپ و بالانس چرخ‌ها لازم است",
      mileageIn: 68050,
      receivedAt: iso(-2),
    },
  });
  await db.invoiceItem.create({
    data: { intakeId: i1.id, itemType: "PART", title: "سیبک فرمان جلو چپ (اصل)", quantity: 1, unitPrice: 4_200_000 },
  });
  await db.invoiceItem.create({
    data: { intakeId: i1.id, itemType: "SERVICE", title: "اجرت تعویض سیبک و تنظیم فرمان", quantity: 1, unitPrice: 1_500_000 },
  });
  await db.intake.update({ where: { id: i1.id }, data: { paidAmount: 2_000_000 } });

  // پذیرش آماده تحویل با فاکتور کامل
  const i2 = await db.intake.create({
    data: {
      garageId: renault.id,
      customerId: c2.id,
      vehicleId: v3.id,
      status: "READY",
      problemDesc: "کم شدن آب رادیات و داغ کردن موتور در ترافیک",
      diagnosis: "تعویض واترپمپ و تسمه تایم توصیه شد",
      mileageIn: 120300,
      receivedAt: iso(-4),
      discount: 500_000,
      paidAmount: 9_500_000,
      invoiceNotes: "گارانتی واترپمپ ۶ ماه است.",
    },
  });
  await db.invoiceItem.create({
    data: { intakeId: i2.id, itemType: "PART", title: "واترپمپ پارس تندر", quantity: 1, unitPrice: 5_800_000 },
  });
  await db.invoiceItem.create({
    data: { intakeId: i2.id, itemType: "PART", title: "تسمه تایم + بلبرینگ", quantity: 1, unitPrice: 3_200_000 },
  });
  await db.invoiceItem.create({
    data: { intakeId: i2.id, itemType: "SERVICE", title: "اجرت باز و بست تایم", quantity: 1, unitPrice: 1_000_000 },
  });

  // پذیرش در انتظار بررسی
  await db.intake.create({
    data: {
      garageId: renault.id,
      customerId: c3.id,
      vehicleId: v4.id,
      status: "PENDING_REVIEW",
      problemDesc: "گاراژ می‌رود پایین، شارژ باتری خوب نیست",
      mileageIn: 150750,
      receivedAt: iso(0),
    },
  });

  // پذیرش در انتظار قطعه
  const i4 = await db.intake.create({
    data: {
      garageId: renault.id,
      customerId: c1.id,
      vehicleId: v2.id,
      status: "WAITING_PARTS",
      problemDesc: "کلچ سفت شده و بوی سوختگی می‌دهد",
      diagnosis: "تعویض دیسک و صفحه و بلبرینگ کلاچ",
      mileageIn: 95100,
      receivedAt: iso(-6),
    },
  });
  await db.invoiceItem.create({
    data: { intakeId: i4.id, itemType: "PART", title: "دیسک و صفحه ساندرو", quantity: 1, unitPrice: 6_900_000 },
  });

  // پذیرش تحویل‌شده
  const i5 = await db.intake.create({
    data: {
      garageId: renault.id,
      customerId: c2.id,
      vehicleId: v3.id,
      status: "DELIVERED",
      problemDesc: "تعویض روغن موتور و فیلترها + چک کامل",
      diagnosis: "سرویس دوره‌ای انجام شد",
      mileageIn: 119800,
      receivedAt: iso(-15),
      deliveredAt: iso(-14),
      paidAmount: 3_850_000,
      invoiceNotes: "سرویس بعدی بعد از ۱۰٬۰۰۰ کیلومتر.",
    },
  });
  await db.invoiceItem.create({
    data: { intakeId: i5.id, itemType: "SERVICE", title: "تعویض روغن موتور + فیلتر روغن و هوا", quantity: 1, unitPrice: 3_850_000 },
  });

  console.log("ثبت مشتری/خودرو نمونه برای تعمیرگاه تهران‌جنوب...");
  const tsC1 = await db.customer.create({
    data: { garageId: tehranSouth.id, fullName: "ناصر قاسمی", phone: "09167778899" },
  });
  await db.vehicle.create({
    data: {
      garageId: tehranSouth.id,
      customerId: tsC1.id,
      make: "پژو",
      model: "پارس",
      year: 1401,
      plate: "66 ط 111 ایران 77",
      mileage: 80000,
    },
  });

  // ---------- پورتال مشتریان ----------
  console.log("ایجاد حساب پورتال مشتری...");
  // حساب مشتری با همان شماره مشتری c1 (امیر حسینی) تا خودروهایش در پورتال دیده شود
  await db.portalAccount.create({
    data: {
      phone: "09121234567",
      passwordHash: hash("123456"),
      fullName: "امیر حسینی",
    },
  });

  function tehranDateOffset(offsetDays: number): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  console.log("ثبت رزروهای نمونه...");
  await db.booking.create({
    data: {
      portalAccountId: (await db.portalAccount.findFirst({ where: { phone: "09121234567" } }))!.id,
      garageId: renault.id,
      date: tehranDateOffset(2),
      slot: "10:00",
      problem: "روغن‌سوزی زیاد دارد و دود آبی از اگزوز می‌آید",
      vehicleMake: "رنو",
      vehicleModel: "ال۹۰",
      vehiclePlate: "12 ب 345 ایران 22",
      status: "PENDING",
    },
  });
  await db.booking.create({
    data: {
      portalAccountId: (await db.portalAccount.findFirst({ where: { phone: "09121234567" } }))!.id,
      garageId: renault.id,
      date: tehranDateOffset(4),
      slot: "16:00",
      problem: "لنت ترمز عقب نیاز به بازرسی دارد",
      vehicleMake: "رنو",
      vehicleModel: "ساندرو",
      vehiclePlate: "34 ج 987 ایران 55",
      status: "CONFIRMED",
    },
  });

  console.log("ثبت عکس نمونه برای پذیرش در حال تعمیر...");
  const demoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#064e3b"/><rect x="40" y="40" width="560" height="320" rx="16" fill="none" stroke="#34d399" stroke-width="3"/><text x="320" y="180" font-size="28" fill="#d1fae5" text-anchor="middle" font-family="sans-serif">عکس قبل از تعمیر</text><text x="320" y="230" font-size="18" fill="#6ee7b7" text-anchor="middle" font-family="sans-serif">سیبک فرمان جلو چپ — رنو ال۹۰</text></svg>`;
  const demoSvgThumb = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#064e3b"/><text x="160" y="105" font-size="16" fill="#d1fae5" text-anchor="middle" font-family="sans-serif">عکس قبل از تعمیر</text></svg>`;
  await db.photo.create({
    data: {
      intakeId: i1.id,
      mime: "image/svg+xml",
      data: Buffer.from(demoSvg).toString("base64"),
      thumb: Buffer.from(demoSvgThumb).toString("base64"),
      caption: "وضعیت اولیه خودرو",
    },
  });

  console.log("\n✅ داده اولیه با موفقیت ثبت شد.");
  console.log("حساب‌ها: admin/admin123 — garage/garage123 — staff/staff123 — tehransouth/ts123456 — alborz/alborz123");
  console.log("پورتال مشتری: 09121234567 / 123456");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
