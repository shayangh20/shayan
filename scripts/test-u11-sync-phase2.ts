// تست E2E فاز ۲ همگام‌سازی (ارتقای ۱۱) — دو مرحله با قطع واقعی سرور:
//   --stage offline    : سرور ابر خاموش است → نوشتن آفلاین، شکست نرم flush، حفظ صف
//   --stage reconnect  : سرور برگشته → تخلیهٔ صف با همان شناسه‌ها + حذف نرم منتشر شده
//                        + گزارش تعارض + عملیات مسموم (dead-letter) + snapshot شامل حذف‌شده‌ها
import { PrismaClient } from "@prisma/client";
import { extendWithChangeLog } from "../src/lib/sync-log";

const CLOUD = process.env.CLOUD_DB!;
const LOCAL = process.env.LOCAL_DB!;
const KEY = process.env.SYNC_KEY!;
const LOCAL_URL = "http://localhost:3902";
const CLOUD_URL = "http://localhost:3901";
const STAGE = process.argv.includes("reconnect") ? "reconnect" : "offline";

const cloudBase = new PrismaClient({ datasources: { db: { url: CLOUD } } });
const localBase = new PrismaClient({ datasources: { db: { url: LOCAL } } });
const cloud = extendWithChangeLog(cloudBase);
const local = extendWithChangeLog(localBase);

let failures = 0;
function check(name: string, cond: boolean, extra = "") {
  console.log(`${cond ? "✓" : "✗"} ${name} ${extra}`);
  if (!cond) failures++;
}

type FlushResult = {
  ok: boolean; enabled: boolean; error?: string;
  pendingPush?: number; lastError?: string | null;
  cycle?: { pulled: number; pushed: number; conflicts: number };
};

async function flush(): Promise<FlushResult> {
  const res = await fetch(`${LOCAL_URL}/api/sync/flush`, { method: "POST" });
  return (await res.json()) as FlushResult;
}

async function conflictsOf(gid: string): Promise<{ t: string; dir: string; entityId: string; note: string }[]> {
  const st = await localBase.syncState.findUnique({ where: { garageId: gid } });
  return st?.conflicts ? JSON.parse(st.conflicts) : [];
}

async function main() {
  const garage = await localBase.garage.findFirst();
  if (!garage) throw new Error("local not seeded");
  const gid = garage.id;

  if (STAGE === "offline") {
    // ---------- T9-الف: نوشتن در قطعی اینترنت ----------
    const c1 = await local.customer.create({ data: { garageId: gid, fullName: "آفلاین یک", phone: "09351000001" } });
    await local.customer.create({ data: { garageId: gid, fullName: "آفلاین دو", phone: "09351000002" } });
    const c3 = await local.customer.create({ data: { garageId: gid, fullName: "آفلاین سه", phone: "09351000003" } });
    await local.customer.delete({ where: { id: c3.id } }); // حذف نرم در قطعی → UPDATE در صف
    void c1;

    const f = await flush();
    check("T9a flush during outage fails gracefully (ok:false)", f.ok === false);
    check("T9a lastError recorded", !!f.lastError, (f.lastError ?? "").slice(0, 80));
    check("T9a queue intact: 4 pending ops (3 create + 1 soft delete)", f.pendingPush === 4, `(pending=${f.pendingPush})`);
    const physC3 = await localBase.customer.findUnique({ where: { id: c3.id } });
    check("T9a soft-deleted row survives outage physically", !!physC3 && !!physC3.deletedAt);
    console.log("OFFLINE STAGE DONE");
  } else {
    // ---------- T9-ب: برگشت اینترنت و تخلیهٔ صف ----------
    const f1 = await flush();
    check("T9b flush after reconnect ok", f1.ok === true, (f1.error ?? "").slice(0, 80));
    check("T9b queue drained", (f1.pendingPush ?? 1) === 0, `(pending=${f1.pendingPush})`);
    const cloudC1 = await cloudBase.customer.findFirst({ where: { fullName: "آفلاین یک" } });
    const cloudC2 = await cloudBase.customer.findFirst({ where: { fullName: "آفلاین دو" } });
    check("T9b offline creates reached cloud", !!cloudC1 && !!cloudC2);
    const cloudC3 = await cloudBase.customer.findFirst({ where: { fullName: "آفلاین سه" } });
    check("T9b offline SOFT DELETE reached cloud (row with deletedAt)", !!cloudC3 && !!cloudC3.deletedAt);

    // ---------- T10 گزارش تعارض ----------
    const t = Date.now();
    await cloud.customer.update({
      where: { id: cloudC1!.id },
      data: { fullName: "برندهٔ ابری", updatedAt: new Date(t + 100_000) },
    });
    await local.customer.update({
      where: { id: cloudC1!.id },
      data: { fullName: "بازندهٔ محلی", updatedAt: new Date(t + 50_000) },
    });
    const f2 = await flush();
    check("T10 flush with conflict ok", f2.ok === true, (f2.error ?? "").slice(0, 80));
    const conf = await conflictsOf(gid);
    check("T10 push conflict recorded in report", conf.some((c) => c.dir === "push" && c.entityId === cloudC1!.id), `(n=${conf.length})`);
    const cloudC1b = await cloudBase.customer.findUnique({ where: { id: cloudC1!.id } });
    check("T10 newer cloud value kept", cloudC1b?.fullName === "برندهٔ ابری");

    // ---------- T11 عملیات مسموم → dead-letter ----------
    await localBase.changeLog.create({
      data: {
        garageId: gid,
        entity: "Customer",
        entityId: "poison-row-x",
        op: "UPSERT",
        payload: JSON.stringify({ id: "poison-row-x", garageId: "garage-ye-digari", fullName: "نفوذ" }),
      },
    });
    const good = await local.customer.create({ data: { garageId: gid, fullName: "پشتِ مسموم", phone: "09351000004" } });
    let partialCycles = 0;
    let deadLettered = false;
    for (let i = 1; i <= 6; i++) {
      const f = await flush();
      if (f.cycle?.note === "partial-push") partialCycles++;
      const conf2 = await conflictsOf(gid);
      if (conf2.some((c) => c.dir === "dead-letter")) deadLettered = true;
      if (deadLettered && f.ok && (f.pendingPush ?? 1) === 0) break;
    }
    check("T11 poison op blocked queue for 4 cycles then dead-lettered",
      partialCycles === 4 && deadLettered, `(partial=${partialCycles})`);
    const fGood = await flush();
    check("T11 queue drains after dead-letter", fGood.ok === true && (fGood.pendingPush ?? 1) === 0);
    const goodOnCloud = await cloudBase.customer.findUnique({ where: { id: good.id } });
    check("T11 op after poison reached cloud", goodOnCloud?.fullName === "پشتِ مسموم");
    const poisonNotApplied = await cloudBase.customer.findUnique({ where: { id: "poison-row-x" } });
    check("T11 poison row never applied", poisonNotApplied === null);

    // ---------- T12 snapshot شامل حذف‌شده‌های نرم ----------
    const snap = await fetch(`${CLOUD_URL}/api/sync/snapshot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: KEY, entity: "Customer" }),
    });
    const snapJson = (await snap.json()) as { rows: string[] };
    const rows = snapJson.rows.map((r) => JSON.parse(r) as { id: string; deletedAt: string | null });
    const c3Row = rows.find((r) => r.id === cloudC3!.id);
    check("T12 snapshot includes soft-deleted rows", !!c3Row && !!c3Row.deletedAt, `(rows=${rows.length})`);

    console.log(failures === 0 ? "ALL PHASE-2 E2E TESTS PASSED" : `${failures} TEST(S) FAILED`);
  }

  await cloudBase.$disconnect();
  await localBase.$disconnect();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("PHASE-2 E2E FAILED:", e);
  process.exit(1);
});
