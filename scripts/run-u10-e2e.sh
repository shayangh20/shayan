#!/usr/bin/env bash
# اجرای تست E2E همگام‌سازی فاز ۱ + فاز ۲ — دو نمونهٔ Next واقعی، دو دیتابیس جدا، قطع اینترنت واقعی
set -e
cd /home/z/my-project/gos
# نمونه‌های سرگردان پورت‌های تست را ببند (عنوان پروسهٔ next-server است؛ با پورت می‌بندیم)
kill_port() {
  for pid in $(ss -ltnp 2>/dev/null | grep ":$1 " | grep -oE "pid=[0-9]+" | cut -d= -f2 | sort -u); do
    kill -9 "$pid" 2>/dev/null || true
  done
}
kill_port 3901
kill_port 3902
sleep 1
rm -rf /tmp/u10 && mkdir -p /tmp/u10/db /tmp/u10/logs
export CLOUD_DB="file:/tmp/u10/db/cloud.db"
export LOCAL_DB="file:/tmp/u10/db/local.db"
export SYNC_KEY=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")

echo "── ۱) ساخت اسکیمای هر دو دیتابیس"
DATABASE_URL=$CLOUD_DB ./node_modules/.bin/prisma db push --skip-generate >/dev/null
DATABASE_URL=$LOCAL_DB ./node_modules/.bin/prisma db push --skip-generate >/dev/null

echo "── ۲) بذر اولیه"
CLOUD_DB=$CLOUD_DB LOCAL_DB=$LOCAL_DB SYNC_KEY=$SYNC_KEY npx --yes tsx scripts/u10-seed.ts

echo "── ۳) بالا آوردن دو نمونه (ابر: 3901 / ویندوزی: 3902)"
DATABASE_URL=$CLOUD_DB nohup ./node_modules/.bin/next start -p 3901 > /tmp/u10/logs/cloud.log 2>&1 &
CLOUD_PID=$!
DATABASE_URL=$LOCAL_DB SYNC_MODE=local SYNC_SERVER_URL=http://localhost:3901 SYNC_KEY=$SYNC_KEY \
  nohup ./node_modules/.bin/next start -p 3902 > /tmp/u10/logs/local.log 2>&1 &
LOCAL_PID=$!

cleanup() { kill -9 $CLOUD_PID $LOCAL_PID 2>/dev/null || true; kill_port 3901; kill_port 3902; }
trap cleanup EXIT

echo "── ۴) انتظار برای بالا آمدن"
for i in $(seq 1 30); do
  A=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3901/ || true)
  B=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3902/ || true)
  if [ "$A" = "200" ] && [ "$B" = "200" ]; then echo "هر دو بالا آمدند"; break; fi
  sleep 1
done

echo "── ۵) تست فاز ۱ (دریافت اولیه، صف، LWW، حذف نرم، امنیت)"
CLOUD_DB=$CLOUD_DB LOCAL_DB=$LOCAL_DB SYNC_KEY=$SYNC_KEY npx --yes tsx scripts/test-u10-sync-e2e.ts
PHASE1=$?

echo "── ۶) فاز ۲ — قطع اینترنت: خاموش‌کردن ابر"
kill -9 $CLOUD_PID; sleep 1
CLOUD_DB=$CLOUD_DB LOCAL_DB=$LOCAL_DB SYNC_KEY=$SYNC_KEY npx --yes tsx scripts/test-u11-sync-phase2.ts --stage offline
OFFLINE=$?

echo "── ۷) فاز ۲ — برگشت اینترنت: روشن‌کردن دوبارهٔ ابر"
kill_port 3901
DATABASE_URL=$CLOUD_DB nohup ./node_modules/.bin/next start -p 3901 > /tmp/u10/logs/cloud2.log 2>&1 &
CLOUD_PID=$!
for i in $(seq 1 30); do
  A=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3901/ || true)
  if [ "$A" = "200" ]; then echo "ابر برگشت"; break; fi
  sleep 1
done
CLOUD_DB=$CLOUD_DB LOCAL_DB=$LOCAL_DB SYNC_KEY=$SYNC_KEY npx --yes tsx scripts/test-u11-sync-phase2.ts --stage reconnect
RECONNECT=$?

echo "── ۸) پایان (phase1=$PHASE1 offline=$OFFLINE reconnect=$RECONNECT)"
[ "$PHASE1" = "0" ] && [ "$OFFLINE" = "0" ] && [ "$RECONNECT" = "0" ]
