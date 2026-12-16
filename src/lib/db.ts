import { PrismaClient } from '@prisma/client'
import { extendWithChangeLog } from '@/lib/sync-log'

// موتور SQLite مسیر نسبی را نسبت به پوشه اجرای پروسه باز می‌کند.
// چیدمان پوشه‌ها ممکن است فرق کند (db داخل پوشه برنامه یا کنار آن)،
// پس اولین مسیری که واقعاً وجود داشته باشد انتخاب می‌شود.
// نکته: fs/path با require دینامیکی می‌گیریم تا باندل مرورگر نشکند؛
// در مرورگر process.env.DATABASE_URL وجود ندارد و زودتر return می‌کنیم.
function resolveDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL
  if (!raw || !raw.startsWith('file:')) return raw
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const req = eval('require') as (id: string) => any
    const fs = req('fs')
    const path = req('path')
    const rel = raw.slice('file:'.length)
    const root = process.cwd()
    // مسیر مطلق (مثل تست‌ها) → همان مسیر؛ مسیر نسبی → مثل قبل با جانشین‌ها
    const candidates = path.isAbsolute(rel)
      ? [rel]
      : [
          path.join(root, rel), // رفتار فعلی (همان DATABASE_URL موجود)
          path.join(root, 'db', 'custom.db'), // db داخل پوشه خود برنامه
          path.join(root, '..', 'db', 'custom.db'), // db کنار پوشه برنامه
        ]
    for (const c of candidates) {
      if (fs.existsSync(c)) return 'file:' + c.replace(/\\/g, '/')
    }
  } catch {}
  return raw
}

const resolvedUrl = resolveDatabaseUrl()

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof extendWithChangeLog> | undefined
  basePrisma: PrismaClient | undefined
}

// کلاینت پایه — موتور همگام‌سازی با آن تغییرات رسیده را بدون ثبت در ChangeLog اعمال می‌کند
export const baseClient = globalForPrisma.basePrisma ?? new PrismaClient({
  log: ['query'],
  ...(resolvedUrl
    ? { datasources: { db: { url: resolvedUrl } } }
    : {}),
})

// فاز همگام‌سازی صفر (ارتقای ۹): هر نوشتن روی جدول‌های همگام‌سازی در ChangeLog ثبت می‌شود
export const db = globalForPrisma.prisma ?? extendWithChangeLog(baseClient)

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.basePrisma = baseClient
  globalForPrisma.prisma = db
}
