// تست عملکردی ارتقای ۸ — موتور نشست پورتال مشتری روی سرور production محلی
//  ۱) نشست p2 معتبر → پورتال رندر می‌شود و lastSeenAt به‌روز می‌شود
//  ۲) کوکی فرمت قدیمی پورتال → رد می‌شود
//  ۳) نشست باطل‌شده → رد می‌شود
//  ۴) توکن اشتباه → رد می‌شود
import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";

const db = new PrismaClient();
const BASE = "http://localhost:3000/";
const HOST = "portal.garash.ir";
const sha256 = (v) => createHash("sha256").update(v).digest("hex");

async function getPortal(cookieValue) {
  const res = await fetch(BASE, { headers: { Host: HOST, Cookie: `garageos_portal=${cookieValue}` } });
  const html = await res.text();
  // پورتالِ واردشده: تب‌ها و نام کاربر؛ صفحهٔ ورود: فرم شماره موبایل بدون تب‌ها
  const inPortal = html.includes("رزرو نوبت") && html.includes("خروج");
  const atLogin = !inPortal;
  return { status: res.status, inPortal, atLogin };
}

async function main() {
  const account = await db.portalAccount.findFirst();
  if (!account) throw new Error("no portal account in dev db");

  // --- ۱) نشست معتبر ---
  const token = randomBytes(32).toString("hex");
  const before = new Date(Date.now() - 120_000);
  const session = await db.portalSession.create({
    data: {
      accountId: account.id,
      tokenHash: sha256(token),
      ip: "127.0.0.1",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
      deviceLabel: "موبایل آیفون — سافاری",
      lastSeenAt: before,
    },
  });
  const r1 = await getPortal(`p2.${session.id}.${token}`);
  const after = await db.portalSession.findUnique({ where: { id: session.id } });
  const seenUpdated = after.lastSeenAt.getTime() > before.getTime() + 60_000;
  console.log(`1) valid p2 session  -> ${r1.status} portal=${r1.inPortal} login=${r1.atLogin} lastSeenUpdated=${seenUpdated}`);
  if (!r1.inPortal) throw new Error("FAIL: valid session did not render portal");
  if (!seenUpdated) throw new Error("FAIL: lastSeenAt not updated");

  // --- ۲) کوکی فرمت قدیمی ---
  const r2 = await getPortal(`${account.id}.${Date.now()}.deadbeef`);
  console.log(`2) legacy cookie     -> ${r2.status} portal=${r2.inPortal} login=${r2.atLogin}`);
  if (r2.inPortal) throw new Error("FAIL: legacy cookie accepted");

  // --- ۳) نشست باطل‌شده ---
  await db.portalSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
  const r3 = await getPortal(`p2.${session.id}.${token}`);
  console.log(`3) revoked session   -> ${r3.status} portal=${r3.inPortal} login=${r3.atLogin}`);
  if (r3.inPortal) throw new Error("FAIL: revoked session accepted");

  // --- ۴) توکن اشتباه ---
  await db.portalSession.update({ where: { id: session.id }, data: { revokedAt: null } });
  const r4 = await getPortal(`p2.${session.id}.${randomBytes(32).toString("hex")}`);
  console.log(`4) wrong token       -> ${r4.status} portal=${r4.inPortal} login=${r4.atLogin}`);
  if (r4.inPortal) throw new Error("FAIL: wrong token accepted");

  // --- پاک‌سازی ---
  await db.portalSession.delete({ where: { id: session.id } });
  console.log("cleanup done — ALL 4 PORTAL SESSION TESTS PASSED");
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("TEST FAILED:", e.message);
  await db.$disconnect();
  process.exit(1);
});
