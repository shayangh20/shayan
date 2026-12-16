// بذر اولیه برای تست E2E همگام‌سازی ارتقای ۱۰
// CLOUD_DB و LOCAL_DB و SYNC_KEY از محیط می‌گیرد؛ هر دو دیتابیس باید خالی و push‌شده باشند.
// ابر: تعمیرگاه + مدیر + ۲ مشتری + ۱ خودرو (همه از طریق کلاینت گسترش‌یافته تا ChangeLog پر شود)
// محلی: همان تعمیرگاه (همان id و کلید — شبیه کپی بازیابی‌شده) + مدیر محلی
import { PrismaClient } from "@prisma/client";
import { extendWithChangeLog } from "../src/lib/sync-log";
import { hashPassword } from "../src/lib/password";

const CLOUD = process.env.CLOUD_DB!;
const LOCAL = process.env.LOCAL_DB!;
const KEY = process.env.SYNC_KEY!;

if (!CLOUD || !LOCAL || !KEY) {
  console.error("CLOUD_DB / LOCAL_DB / SYNC_KEY required");
  process.exit(1);
}

async function main() {
  const cloudBase = new PrismaClient({ datasources: { db: { url: CLOUD } } });
  const localBase = new PrismaClient({ datasources: { db: { url: LOCAL } } });
  const cloud = extendWithChangeLog(cloudBase);
  const local = extendWithChangeLog(localBase);

  const garage = await cloud.garage.create({
    data: { name: "تعمیرگاه تست همگام", slug: "sync-e2e", syncKey: KEY },
  });

  await cloudBase.user.create({
    data: { username: "cloud-admin", password: hashPassword("test1234"), fullName: "مدیر ابری", role: "GARAGE_ADMIN", garageId: garage.id },
  });
  // همان تعمیرگاه در دیتابیس محلی (کپی همگام‌شونده) — قبل از کاربرِ محلی
  await localBase.garage.create({
    data: { id: garage.id, name: garage.name, slug: garage.slug, syncKey: KEY },
  });
  await localBase.user.create({
    data: { username: "local-admin", password: hashPassword("test1234"), fullName: "مدیر محلی", role: "GARAGE_ADMIN", garageId: garage.id },
  });

  const c1 = await cloud.customer.create({
    data: { garageId: garage.id, fullName: "مشتری ابری یک", phone: "09121111111" },
  });
  const c2 = await cloud.customer.create({
    data: { garageId: garage.id, fullName: "مشتری ابری دو", phone: "09122222222" },
  });
  await cloud.vehicle.create({
    data: { garageId: garage.id, customerId: c1.id, make: "پژو", model: "پارس", year: 1400 },
  });

  console.log("seeded:", JSON.stringify({ garageId: garage.id, c1: c1.id, c2: c2.id }));
  await cloudBase.$disconnect();
  await localBase.$disconnect();
}

main().catch((e) => {
  console.error("seed failed:", e);
  process.exit(1);
});
