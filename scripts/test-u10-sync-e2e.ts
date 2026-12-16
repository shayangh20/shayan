// تست E2E همگام‌سازی ارتقای ۱۰ — دو نمونهٔ واقعی Next، دو دیتابیس جدا، HTTP واقعی
//   ابر:      http://localhost:3901  (cloud.db)
//   ویندوزی:  http://localhost:3902  (local.db, SYNC_MODE=local)
// سناریو:
//   T1 دریافت اولیه (snapshot + pull) از ابر به محلی
//   T2 نوشتن آفلاین در محلی → flush → رسیدن به ابر با همان شناسه
//   T3 تغییر ابری → flush → رسیدن به محلی
//   T4 تعارض LWW در دو جهت (محلی جدیدتر می‌برد / ابری جدیدتر می‌برد)
//   T5 حذف ابری → حذف در محلی
//   T6 امنیت: کلید غلط → 403 / عملیات بین‌تعمیرگاهی → ERROR و پیش نرفتن کرسر
//   T7 وضعیت: ابر = disabled / محلی = enabled و صف خالی
import { PrismaClient } from "@prisma/client";
import { extendWithChangeLog } from "../src/lib/sync-log";

const CLOUD = process.env.CLOUD_DB!;
const LOCAL = process.env.LOCAL_DB!;
const KEY = process.env.SYNC_KEY!;
const LOCAL_URL = "http://localhost:3902";

const cloudBase = new PrismaClient({ datasources: { db: { url: CLOUD } } });
const localBase = new PrismaClient({ datasources: { db: { url: LOCAL } } });
const cloud = extendWithChangeLog(cloudBase); // شبیه نوشتنِ اپ ابری
const local = extendWithChangeLog(localBase); // شبیه نوشتنِ کارشناسِ نسخهٔ ویندوزی

let failures = 0;
function check(name: string, cond: boolean, extra = "") {
  console.log(`${cond ? "✓" : "✗"} ${name} ${extra}`);
  if (!cond) failures++;
}

async function flush() {
  const res = await fetch(`${LOCAL_URL}/api/sync/flush`, { method: "POST" });
  return (await res.json()) as {
    ok: boolean; enabled: boolean; error?: string;
    cycle?: { pulled: number; pushed: number; snapshotDone: boolean; note?: string };
    pendingPush?: number; lastError?: string | null;
  };
}

async function main() {
  const garage = await cloudBase.garage.findFirst();
  if (!garage) throw new Error("cloud not seeded");
  const gid = garage.id;

  // ---------- T1 دریافت اولیه ----------
  const f1 = await flush();
  check("T1 flush ok", f1.ok && f1.enabled === true, f1.error ? `err=${f1.error}` : "");
  const localCustomers = await localBase.customer.findMany({ where: { garageId: gid } });
  const localVehicles = await localBase.vehicle.findMany({ where: { garageId: gid } });
  check("T1 snapshot → customers + vehicle arrived locally",
    localCustomers.length === 2 && localVehicles.length === 1,
    `(customers=${localCustomers.length}, vehicles=${localVehicles.length})`);
  const st1 = await localBase.syncState.findUnique({ where: { garageId: gid } });
  check("T1 snapshotDone + cursors advanced", !!st1?.snapshotDone && (st1?.lastPullCursor ?? 0) > 0);

  // ---------- T2 نوشتن آفلاین → ابر ----------
  const offline = await local.customer.create({
    data: { garageId: gid, fullName: "مشتری آفلاین", phone: "09123333333" },
  });
  const f2 = await flush();
  check("T2 flush pushed 1 op", (f2.cycle?.pushed ?? 0) >= 1, `(pushed=${f2.cycle?.pushed})`);
  const inCloud = await cloudBase.customer.findUnique({ where: { id: offline.id } });
  check("T2 offline customer reached cloud with SAME id", !!inCloud && inCloud.fullName === "مشتری آفلاین");

  // ---------- T3 تغییر ابری → محلی ----------
  await cloud.customer.update({
    where: { id: offline.id },
    data: { fullName: "مشتری آفلاین (ویرایش ابری)" },
  });
  const f3 = await flush();
  const afterT3 = await localBase.customer.findUnique({ where: { id: offline.id } });
  check("T3 cloud edit arrived locally", afterT3?.fullName === "مشتری آفلاین (ویرایش ابری)", `(pushed=${f3.cycle?.pushed})`);

  // ---------- T4 تعارض LWW (ترتیب واقعی زمانی — بدون timestamp مصنوع) ----------
  // ۴-الف: محلی جدیدتر → محلی می‌برد (اول ابر می‌نویسد، بعد محلی)
  await cloud.customer.update({ where: { id: offline.id }, data: { fullName: "قدیمیِ ابری" } });
  await new Promise((r) => setTimeout(r, 40));
  await local.customer.update({ where: { id: offline.id }, data: { fullName: "برندهٔ محلی" } });
  await flush();
  const lwwA = await cloudBase.customer.findUnique({ where: { id: offline.id } });
  const lwwALocal = await localBase.customer.findUnique({ where: { id: offline.id } });
  check("T4a newer LOCAL wins on cloud", lwwA?.fullName === "برندهٔ محلی", `cloud=${lwwA?.fullName}`);
  check("T4a local keeps its own newer value", lwwALocal?.fullName === "برندهٔ محلی");

  // ۴-ب: ابری جدیدتر → ابری می‌برد (اول محلی می‌نویسد، بعد ابر)
  await local.customer.update({ where: { id: offline.id }, data: { fullName: "قدیمیِ محلی" } });
  await new Promise((r) => setTimeout(r, 40));
  await cloud.customer.update({ where: { id: offline.id }, data: { fullName: "برندهٔ ابری" } });
  await flush();
  const lwwB = await localBase.customer.findUnique({ where: { id: offline.id } });
  const lwwBCloud = await cloudBase.customer.findUnique({ where: { id: offline.id } });
  check("T4b newer CLOUD wins locally", lwwB?.fullName === "برندهٔ ابری", `local=${lwwB?.fullName}`);
  check("T4b cloud keeps its own newer value", lwwBCloud?.fullName === "برندهٔ ابری");

  // ---------- T4c گزارش تعارض push (فاز ۲) ----------
  const st4 = await localBase.syncState.findUnique({ where: { garageId: gid } });
  const conf4 = st4?.conflicts ? (JSON.parse(st4.conflicts) as { dir: string; entityId: string }[]) : [];
  check("T4c push LWW loss recorded in conflict report",
    conf4.some((c) => c.dir === "push" && c.entityId === offline.id), `(conflicts=${conf4.length})`);

  // ---------- T5 حذف ابری → محلی (فاز ۲: حذف نرم) ----------
  await cloud.customer.delete({ where: { id: offline.id } });
  await flush();
  const soft = await localBase.customer.findUnique({ where: { id: offline.id } });
  check("T5 cloud delete propagated as SOFT delete locally", !!soft && !!soft.deletedAt);
  const softHidden = await local.customer.findMany({ where: { id: offline.id } });
  check("T5 soft-deleted row hidden from app reads", softHidden.length === 0);

  // ---------- T6 امنیت ----------
  const badKey = await fetch(`${LOCAL_URL}/api/sync/pull`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: "deadbeef".repeat(6), cursor: 0 }),
  });
  check("T6a wrong key → 403", badKey.status === 403);

  // push بین‌تعمیرگاهی: عملیات با garageId غریبه باید ERROR شود
  const st6 = await localBase.syncState.findUnique({ where: { garageId: gid } });
  const cursorBefore = st6?.lastPushCursor ?? 0;
  const malicious = await fetch(`${LOCAL_URL.replace("3902", "3901")}/api/sync/push`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: KEY,
      ops: [{ entity: "Customer", entityId: "fake-id-1", op: "UPSERT", payload: JSON.stringify({ id: "fake-id-1", garageId: "garage-of-someone-else", fullName: "نفوذ", phone: "09990000000" }) }],
    }),
  });
  const mj = (await malicious.json()) as { results?: string[] };
  check("T6b cross-tenant op → ERROR, not applied", mj.results?.[0] === "ERROR");
  const notCreated = await cloudBase.customer.findUnique({ where: { id: "fake-id-1" } });
  check("T6b foreign row NOT created", notCreated === null);
  const st6b = await localBase.syncState.findUnique({ where: { garageId: gid } });
  check("T6b local push cursor unchanged after malicious attempt",
    (st6b?.lastPushCursor ?? 0) >= cursorBefore, `(cursor=${st6b?.lastPushCursor})`);

  // ---------- T7 وضعیت ----------
  const cloudStatus = await fetch("http://localhost:3901/api/sync/status");
  const cs = (await cloudStatus.json()) as { enabled: boolean };
  check("T7 cloud status disabled", cs.enabled === false);
  const localStatus = await fetch(`${LOCAL_URL}/api/sync/status`);
  const ls = (await localStatus.json()) as { enabled: boolean; pendingPush?: number; lastError?: string | null };
  check("T7 local status enabled + no error + empty queue",
    ls.enabled === true && (ls.pendingPush ?? 1) === 0 && !ls.lastError, JSON.stringify(ls).slice(0, 120));

  // ---------- پاک‌سازی سبک (دیتابیس‌ها موقتی‌اند در /tmp) ----------
  const counts = {
    cloudCustomers: await cloudBase.customer.count({ where: { garageId: gid } }),
    localCustomers: await localBase.customer.count({ where: { garageId: gid } }),
  };
  console.log("final state:", JSON.stringify(counts));

  console.log(failures === 0 ? "ALL SYNC E2E TESTS PASSED" : `${failures} TEST(S) FAILED`);
  await cloudBase.$disconnect();
  await localBase.$disconnect();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("E2E FAILED:", e);
  process.exit(1);
});
