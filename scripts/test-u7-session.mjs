// تست عملکردی ارتقای ۷ — چرخهٔ کامل نشست روی سرور production محلی
//  ۱) نشست v2 معتبر → پنل تعمیرگاه رندر می‌شود و lastSeenAt به‌روز می‌شود
//  ۲) کوکی فرمت قدیمی → رد می‌شود (صفحهٔ ورود)
//  ۳) نشست باطل‌شده → رد می‌شود
//  ۴) توکن اشتباه → رد می‌شود
import { PrismaClient } from "@prisma/client";
import { createHash, createHmac, randomBytes } from "node:crypto";

const db = new PrismaClient();
const BASE = "http://localhost:3000/";
const HOST = "panel.garash.ir";
const SECRET = "garageos-session-secret-1404"; // از سورس خود پروژه — فقط برای تست محلی

const sha256 = (v) => createHash("sha256").update(v).digest("hex");
const legacySign = (p) => createHmac("sha256", SECRET).update(p).digest("hex");

async function getPanel(cookieValue) {
  const res = await fetch(BASE, { headers: { Host: HOST, Cookie: `garageos_session=${cookieValue}` } });
  const html = await res.text();
  const inPanel =
    html.includes("تنظیمات تعمیرگاه") || html.includes("پذیرش خودرو") || html.includes("اسناد مالی و انبار");
  const atLogin = html.includes("نام کاربری") && !inPanel;
  return { status: res.status, inPanel, atLogin };
}

async function main() {
  const user = await db.user.findFirst({ where: { garageId: { not: null } } });
  if (!user) throw new Error("no garage user in dev db");

  // --- ۱) نشست معتبر ---
  const token = randomBytes(32).toString("hex");
  const before = new Date(Date.now() - 120_000); // ۲ دقیقه قبل → lastSeen باید به‌روز شود
  const session = await db.userSession.create({
    data: {
      userId: user.id,
      tokenHash: sha256(token),
      ip: "127.0.0.1",
      userAgent: "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36",
      deviceLabel: "موبایل اندروید — کروم",
      lastSeenAt: before,
    },
  });
  const r1 = await getPanel(`v2.${session.id}.${token}`);
  const after = await db.userSession.findUnique({ where: { id: session.id } });
  const seenUpdated = after.lastSeenAt.getTime() > before.getTime() + 60_000;
  console.log(`1) valid v2 session   -> ${r1.status} panel=${r1.inPanel} login=${r1.atLogin} lastSeenUpdated=${seenUpdated}`);
  if (!r1.inPanel || r1.atLogin) throw new Error("FAIL: valid session did not render panel");
  if (!seenUpdated) throw new Error("FAIL: lastSeenAt not updated");
  if (!after.deviceLabel.includes("اندروید")) throw new Error("FAIL: device label wrong in db: " + after.deviceLabel);

  // --- ۲) کوکی فرمت قدیمی (امضای درست!) ---
  const legacyPayload = `${user.id}.${Date.now()}`;
  const r2 = await getPanel(`${legacyPayload}.${legacySign(legacyPayload)}`);
  console.log(`2) legacy signed cookie -> ${r2.status} panel=${r2.inPanel} login=${r2.atLogin}`);
  if (r2.inPanel) throw new Error("FAIL: legacy cookie accepted");

  // --- ۳) نشست باطل‌شده ---
  await db.userSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
  const r3 = await getPanel(`v2.${session.id}.${token}`);
  console.log(`3) revoked session     -> ${r3.status} panel=${r3.inPanel} login=${r3.atLogin}`);
  if (r3.inPanel) throw new Error("FAIL: revoked session accepted");

  // --- ۴) توکن اشتباه ---
  await db.userSession.update({ where: { id: session.id }, data: { revokedAt: null } });
  const r4 = await getPanel(`v2.${session.id}.${randomBytes(32).toString("hex")}`);
  console.log(`4) wrong token         -> ${r4.status} panel=${r4.inPanel} login=${r4.atLogin}`);
  if (r4.inPanel) throw new Error("FAIL: wrong token accepted");

  // --- پاک‌سازی ---
  await db.userSession.delete({ where: { id: session.id } });
  console.log("cleanup done — ALL 4 SESSION TESTS PASSED");
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("TEST FAILED:", e.message);
  await db.$disconnect();
  process.exit(1);
});
