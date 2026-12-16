// تست عملکردی ارتقای ۹ — دفتر تغییرات (ChangeLog) روی همهٔ الگوهای نوشتن
//  ۱) create تکی → ردیف CREATE با اسنپ‌شات کامل + garageId
//  ۲) update تکی → ردیف UPDATE با اسنپ‌شات
//  ۳) فرزند (InvoiceItem) → garageId از والد (Intake) حل می‌شود
//  ۴) updateMany → یک ردیف UPDATE به‌ازای هر شناسه
//  ۵) deleteMany روی فرزند با where والد → حذف نرم: ردیف UPDATE با deletedAt + ردیف فیزیکی می‌ماند
//  ۶) createMany → یک ردیف CREATE به‌ازای هر ردیف (شناسه‌های پخش‌پذیر)
//  ۷) delete تکی → حذف نرم + آبشار فرزندان (فایل‌های فاکتور هم deletedAt می‌گیرند)
//  ۸) خواندن‌ها چیزی ثبت نمی‌کنند
//  ۹) فیلتر خواندن: حذف‌شدهٔ نرم در findMany/findUnique و include تو در تو پنهان است (فاز ۲)
// همهٔ رکوردها روی تعمیرگاه تستی ساخته و در پایان پاک می‌شوند.
import { PrismaClient } from "@prisma/client";
import { extendWithChangeLog } from "../src/lib/sync-log";

const base = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
const db = extendWithChangeLog(base);

async function cleanupGarage(gid: string) {
  await base.booking.deleteMany({ where: { garageId: gid } });
  await base.intake.deleteMany({ where: { garageId: gid } });
  await base.vehicle.deleteMany({ where: { garageId: gid } });
  await base.customer.deleteMany({ where: { garageId: gid } });
  await base.changeLog.deleteMany({ where: { garageId: gid } });
  await base.garage.delete({ where: { id: gid } }).catch(() => {});
}

async function main() {
  // پیش‌پاک‌سازی بقایای اجراهای قبلی
  for (const g of await base.garage.findMany({ where: { name: "تست فاز صفر" } })) {
    await cleanupGarage(g.id);
  }
  await base.portalAccount.deleteMany({ where: { phone: { startsWith: "09399999" } } });

  const garage = await base.garage.create({
    data: { name: "تست فاز صفر", slug: "test-phase0-" + Date.now() },
  });
  const gid = garage.id;
  let failures = 0;

  function check(name: string, cond: boolean, extra = "") {
    console.log(`${cond ? "✓" : "✗"} ${name} ${extra}`);
    if (!cond) failures++;
  }

  // --- ۱) create تکی ---
  const cust = await db.customer.create({
    data: { garageId: gid, fullName: "مشتری تستی", phone: "09120000000" },
  });
  const r1 = await base.changeLog.findFirst({
    where: { entity: "Customer", entityId: cust.id },
    orderBy: { id: "desc" },
  });
  check("1) create → CREATE row", r1?.op === "CREATE" && r1.garageId === gid);
  const snap1 = r1?.payload ? JSON.parse(r1.payload) : null;
  check("   snapshot has fullName", snap1?.fullName === "مشتری تستی");

  // --- ۲) update تکی ---
  await db.customer.update({ where: { id: cust.id }, data: { fullName: "مشتری ویرایش‌شده" } });
  const r2 = await base.changeLog.findFirst({
    where: { entity: "Customer", entityId: cust.id, op: "UPDATE" },
    orderBy: { id: "desc" },
  });
  const snap2 = r2?.payload ? JSON.parse(r2.payload) : null;
  check("2) update → UPDATE row with snapshot", !!r2 && snap2?.fullName === "مشتری ویرایش‌شده");

  // --- ۳) فرزند: intake + invoiceItem → garageId از والد ---
  const vehicle = await db.vehicle.create({
    data: { garageId: gid, customerId: cust.id, make: "پژو", model: "۲۰۶" },
  });
  const intake = await db.intake.create({
    data: { garageId: gid, customerId: cust.id, vehicleId: vehicle.id, status: "REPAIRING" },
  });
  const item = await db.invoiceItem.create({
    data: { intakeId: intake.id, itemType: "SERVICE", title: "کارکرد", quantity: 1, unitPrice: 100000 },
  });
  const r3 = await base.changeLog.findFirst({
    where: { entity: "InvoiceItem", entityId: item.id },
    orderBy: { id: "desc" },
  });
  check("3) child garageId resolved from parent", r3?.garageId === gid, `(got ${r3?.garageId})`);

  // --- ۴) updateMany روی Booking (پیش‌خوانی) ---
  const acc = await base.portalAccount.create({
    data: { phone: "09399999" + String(Date.now()).slice(-3), fullName: "مشتری تستی پورتال", passwordHash: "x" },
  });
  const b1 = await db.booking.create({
    data: { portalAccountId: acc.id, garageId: gid, date: "2026-12-20", slot: "10:00", problem: "تست" },
  });
  const b2 = await db.booking.create({
    data: { portalAccountId: acc.id, garageId: gid, date: "2026-12-21", slot: "11:00", problem: "تست۲" },
  });
  const up = await db.booking.updateMany({
    where: { garageId: gid },
    data: { problem: "ویرایش انبوه" },
  });
  const r4 = await base.changeLog.findMany({
    where: { entity: "Booking", op: "UPDATE", garageId: gid },
    orderBy: { id: "desc" },
  });
  check("4) updateMany → one UPDATE row per id", r4.length === 2 && up.count === 2, `(rows=${r4.length}, count=${up.count})`);

  // --- ۵) deleteMany روی فرزند با where والد → حذف نرم (فاز ۲) ---
  const item2 = await db.invoiceItem.create({
    data: { intakeId: intake.id, itemType: "PART", title: "قطعه", quantity: 2, unitPrice: 50000 },
  });
  await db.invoiceItem.deleteMany({ where: { intakeId: intake.id } });
  const r5 = await base.changeLog.findMany({
    where: { entity: "InvoiceItem", op: "UPDATE", garageId: gid },
    orderBy: { id: "desc" },
  });
  const softSnap5 = r5.map((r) => (r.payload ? JSON.parse(r.payload) : null));
  check("5) soft deleteMany → UPDATE rows with deletedAt + garageId",
    r5.length === 2 && softSnap5.every((p) => !!p?.deletedAt), `(rows=${r5.length})`);
  check("   item2 recorded", r5.some((r) => r.entityId === item2.id));
  const phys5 = await base.invoiceItem.findMany({ where: { intakeId: intake.id } });
  check("   physical rows survive (soft)", phys5.length === 2 && phys5.every((r) => !!r.deletedAt));

  // --- ۶) createMany ---
  const files = await db.invoiceFile.createMany({
    data: [
      { intakeId: intake.id, fileName: "a.pdf", size: 10, data: "ZA==" },
      { intakeId: intake.id, fileName: "b.pdf", size: 20, data: "ZQ==" },
    ],
  });
  const r6 = await base.changeLog.findMany({
    where: { entity: "InvoiceFile", op: "CREATE", garageId: gid },
  });
  const hasData = r6.every((r) => r.payload && JSON.parse(r.payload).fileName);
  check("6) createMany → one CREATE row per row (replayable ids)", files.count === 2 && r6.length === 2 && hasData);

  // --- ۷) delete تکی → حذف نرم + آبشار (اول فرزندان، بعد مشتری) ---
  await db.intake.delete({ where: { id: intake.id } });
  await db.vehicle.delete({ where: { id: vehicle.id } });
  await db.customer.delete({ where: { id: cust.id } });
  const r7 = await base.changeLog.findFirst({
    where: { entity: "Customer", entityId: cust.id, op: "UPDATE" },
    orderBy: { id: "desc" },
  });
  const snap7 = r7?.payload ? JSON.parse(r7.payload) : null;
  check("7) delete → soft UPDATE row with deletedAt", !!snap7 && !!snap7.deletedAt);
  const physIntake = await base.intake.findUnique({ where: { id: intake.id } });
  const physFiles = await base.invoiceFile.findMany({ where: { intakeId: intake.id } });
  check("   intake soft + invoiceFiles cascaded soft",
    !!physIntake?.deletedAt && physFiles.length === 2 && physFiles.every((f) => !!f.deletedAt));

  // --- ۸) خواندن‌ها ثبت نمی‌شوند ---
  const before = await base.changeLog.count();
  await db.customer.findMany({ where: { garageId: gid } });
  await db.vehicle.count();
  const after = await base.changeLog.count();
  check("8) reads not logged", before === after);

  // --- ۹) فیلتر خواندن: حذف‌شدهٔ نرم پنهان است، مستقیم و تو در تو (فاز ۲) ---
  const cust3 = await db.customer.create({ data: { garageId: gid, fullName: "مشتری زنده", phone: "09120000003" } });
  const veh3 = await db.vehicle.create({ data: { garageId: gid, customerId: cust3.id, make: "سمند", model: "EF" } });
  const it3 = await db.intake.create({ data: { garageId: gid, customerId: cust3.id, vehicleId: veh3.id, status: "REPAIRING" } });
  const itemA = await db.invoiceItem.create({ data: { intakeId: it3.id, itemType: "SERVICE", title: "A", quantity: 1, unitPrice: 1 } });
  const itemB = await db.invoiceItem.create({ data: { intakeId: it3.id, itemType: "SERVICE", title: "B", quantity: 1, unitPrice: 2 } });
  await db.invoiceItem.delete({ where: { id: itemB.id } });
  const t9a = await db.invoiceItem.findMany({ where: { intakeId: it3.id } });
  check("9a) top-level findMany hides soft-deleted", t9a.length === 1 && t9a[0].id === itemA.id);
  const t9b = await db.intake.findUnique({ where: { id: it3.id }, include: { items: true } });
  check("9b) nested include object form filtered", (t9b?.items?.length ?? 0) === 1);
  const t9c = await db.customer.findUnique({ where: { id: cust3.id }, include: { vehicles: true } });
  check("9c) nested include true-form filtered", (t9c?.vehicles?.length ?? 0) === 1 && t9c?.vehicles?.[0]?.id === veh3.id);
  const t9d = await base.invoiceItem.findUnique({ where: { id: itemB.id } });
  check("9d) physical row survives with deletedAt", !!t9d && !!t9d.deletedAt && !!(t9d as { updatedAt?: unknown }).updatedAt);

  // --- پاک‌سازی کامل تعمیرگاه تستی ---
  await cleanupGarage(gid); // اول رزروها (FK به حساب پورتال)، بعد حساب
  await base.portalAccount.delete({ where: { id: acc.id } });
  const leftover = await base.changeLog.count({ where: { garageId: gid } });
  check("cleanup", leftover === 0);

  console.log(failures === 0 ? "ALL CHANGE-LOG TESTS PASSED" : `${failures} TEST(S) FAILED`);
  await base.$disconnect();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error("TEST FAILED:", e);
  await base.$disconnect();
  process.exit(1);
});
