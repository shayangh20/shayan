// حذف خودکار عکس‌های قدیمی‌تر از ۳۰ روز (سیاست نگه‌داری تصاویر MyGarage)
// اجرا:  node scripts/cleanup-old-photos.mjs   (روی سرور از پوشهٔ اپ، با کرون روزانه)
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const RETENTION_DAYS = 30;

async function main() {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const result = await prisma.photo.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  const stamp = new Date().toISOString();
  console.log(`[${stamp}] photos cleaned: ${result.count} (older than ${RETENTION_DAYS} days)`);
}

main()
  .catch((e) => {
    console.error("cleanup failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
