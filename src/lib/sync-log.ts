// لایهٔ سرویس مشترک همگام‌سازی — فاز صفر (ارتقای ۹) + فاز ۲ (ارتقای ۱۱)
// با یک Prisma query extension رفتار جدول‌های همگام‌سازی یکدست می‌شود:
//
// نوشتن‌ها → دفتر تغییرات (ChangeLog):
//  - create/update/upsert تکی: اسنپ‌شات کامل رکورد
//  - createMany: قبل از اجرا به هر ردیف شناسهٔ قطعی تزریق می‌شود و هر ردیف با
//    اسنپ‌شات کاملِ بعد از ساخت ثبت می‌شود — پخش‌پذیر در همگام‌سازی با همان شناسه‌ها
//  - updateMany/deleteMany: یک ردیف به‌ازای هر شناسهٔ تحت‌تأثیر، با اسنپ‌شات کامل بعد از اجرا
//
// حذف نرم (فاز ۲):
//  - delete/deleteMany روی جدول‌های همگام‌سازی به «ثبت deletedAt» تبدیل می‌شود؛
//    ردیف فیزیکی می‌ماند و به‌صورت UPDATE عادی همگام می‌شود (LWW خودکار).
//  - حذف والد، فرزندانِ آبشاری را هم نرم حذف می‌کند (SOFT_CASCADE) تا رفتار
//    با حذف سختِ قبلی هم‌ارزش بماند.
//  - عملیات DELETE قدیمی (صفِ نسخه‌های قبل از ارتقای ۱۱) همچنان به‌صورت سخت
//    اعمال می‌شود — سازگار با عقب.
//
// خواندن‌ها → پنهان‌سازی حذف‌شده‌ها:
//  - هر خواندن مستقیم روی جدول‌های همگام‌سازی خودکار «deletedAt: null» می‌گیرد؛
//  - خواندن‌های تو در تو (include/select روی رابطه‌های به-کثرِ همگام‌سازی) هم
//    با TO_MANY_RELATIONS فیلتر می‌شوند تا ردیف حذف‌شده در هیچ فهرستی ظاهر نشود.
//
// ⚠️ موتور همگام‌سازی و مسیرهای sync با «کلاینت پایه» کار می‌کنند (بدون این
//     گسترش) تا حلقهٔ ثبت و فیلترِ اشتباه پیش نیاید.
//  - خطای ثبت هرگز عملیات اصلی را نمی‌شکند (فقط لاگ خطا).

import { randomUUID } from "crypto";
import type { PrismaClient } from "@prisma/client";

/** جدول‌هایی که نسخهٔ ویندوزی/آفلاین به آن‌ها نیاز دارد */
export const SYNC_MODELS = new Set([
  "Customer",
  "Vehicle",
  "Intake",
  "InvoiceItem",
  "IntakePayment",
  "InvoiceFile",
  "Photo",
  "Part",
  "PurchaseInvoice",
  "PurchaseItem",
  "PurchaseFile",
  "StockMovement",
  "Booking",
]);

const WRITE_OPS = new Set([
  "create",
  "createMany",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "upsert",
]);

/** عملیات خواندنی که باید حذف‌شده‌های نرم را پنهان کنند */
const READ_OPS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
]);

/** جداول فرزند: کلید والد برای حل garageId (صادر شده برای هستهٔ همگام‌سازی)
 *  parent = نام دلیگیت Prisma والد (برای findUnique) / rel = نام فیلد رابطه در فرزند (برای فیلتر تو در تو) */
export const PARENT_FIELD: Record<string, { parent: string; fk: string; rel: string }> = {
  InvoiceItem: { parent: "intake", fk: "intakeId", rel: "intake" },
  IntakePayment: { parent: "intake", fk: "intakeId", rel: "intake" },
  InvoiceFile: { parent: "intake", fk: "intakeId", rel: "intake" },
  Photo: { parent: "intake", fk: "intakeId", rel: "intake" },
  PurchaseItem: { parent: "purchaseInvoice", fk: "invoiceId", rel: "invoice" },
  PurchaseFile: { parent: "purchaseInvoice", fk: "invoiceId", rel: "invoice" },
};

/** فاز ۲: رابطه‌های «به-کثر» مدل‌های همگام‌سازی — برای فیلتر خواندن‌های تو در تو */
export const TO_MANY_RELATIONS: Record<string, Record<string, string>> = {
  Customer: { vehicles: "Vehicle", intakes: "Intake" },
  Vehicle: { intakes: "Intake" },
  Intake: {
    items: "InvoiceItem",
    payments: "IntakePayment",
    photos: "Photo",
    invoiceFiles: "InvoiceFile",
  },
  PurchaseInvoice: { items: "PurchaseItem", files: "PurchaseFile" },
  Part: { invoiceItems: "InvoiceItem", purchaseItems: "PurchaseItem", movements: "StockMovement" },
};

/** فاز ۲: فرزندانِ آبشاری حذف نرم — با حذف والد، این‌ها هم deletedAt می‌گیرند
 *  (هم‌ارزشِ onDelete: Cascade در حذف سختِ قبلی) */
export const SOFT_CASCADE: Record<string, { model: string; fk: string }[]> = {
  Customer: [{ model: "Vehicle", fk: "customerId" }],
  Intake: [
    { model: "InvoiceItem", fk: "intakeId" },
    { model: "IntakePayment", fk: "intakeId" },
    { model: "InvoiceFile", fk: "intakeId" },
    { model: "Photo", fk: "intakeId" },
  ],
  PurchaseInvoice: [
    { model: "PurchaseItem", fk: "invoiceId" },
    { model: "PurchaseFile", fk: "invoiceId" },
  ],
};

type ChangeRow = { entityId: string; op: string; payload: string };

type QueryParams = {
  model?: string;
  operation?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  args?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query: (args: any) => Promise<any>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveGarageId(prisma: any, model: string, row: any): Promise<string | null> {
  if (!row) return null;
  if (typeof row.garageId === "string" && row.garageId) return row.garageId;
  const parent = PARENT_FIELD[model];
  if (!parent || !row[parent.fk]) return null;
  const p = await prisma[parent.parent].findUnique({
    where: { id: row[parent.fk] },
    select: { garageId: true },
  });
  return p?.garageId ?? null;
}

/** تزریق «deletedAt: null» به شرط خواندن — فیلتر صریحِ صدا زننده محترم است */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function injectReadFilter(args: any): void {
  // eslint-disable-next-line no-param-reassign
  args = args ?? {};
  args.where = args.where ?? {};
  if (args.where.deletedAt === undefined) args.where.deletedAt = null;
}

/** پیمایش include/select و فیلتر رابطه‌های به-کثرِ همگام‌سازی (بازگشتی) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function filterNested(model: string, container: any, depth = 0): void {
  if (!container || typeof container !== "object" || depth > 6) return;
  const rels = TO_MANY_RELATIONS[model];
  if (!rels) return;
  for (const key of Object.keys(rels)) {
    const target = rels[key];
    if (!(key in container)) continue;
    const value = container[key];
    if (value === true) {
      container[key] = { where: { deletedAt: null } };
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      if (value.where?.deletedAt === undefined) {
        value.where = { ...(value.where ?? {}), deletedAt: null };
      }
      if (value.include) filterNested(target, value.include, depth + 1);
      if (value.select) filterNested(target, value.select, depth + 1);
    }
  }
}

/**
 * کلاینت پایه را با دفتر تغییرات + حذف نرم + فیلتر خواندن گسترش می‌دهد.
 * پیش‌خوانی و ثبتِ ردیف‌ها روی کلاینت پایه انجام می‌شود تا خودش در دفتر نیفتد.
 * خروجی با تایپ PrismaClient برگردانده می‌شود تا تایپ‌های کل کد موجود دست‌نخورده بماند.
 */
export function extendWithChangeLog(base: PrismaClient): PrismaClient {
  // هندلرِ آبشار حذف نرم به کلاینت گسترش‌یافته نیاز دارد تا فرزندان هم ثبت شوند
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let extRef: any = null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const writeHandler = async (p: any) => {
    const { model, operation, args, query } = p as QueryParams;
    const isSyncWrite =
      !!model && SYNC_MODELS.has(model) && !!operation && WRITE_OPS.has(operation);
    if (!isSyncWrite) return query(args);

    const now = new Date();

    // ---------- حذف تکی → حذف نرم + آبشار + ثبت ----------
    if (operation === "delete" && typeof args?.where?.id === "string") {
      try {
        const updated = await base[model].update({
          where: { id: args.where.id },
          data: { deletedAt: now },
        });
        // فرزندان آبشاری — از طریق کلاینت گسترش‌یافته تا هرکدام در دفتر ثبت شوند
        for (const c of SOFT_CASCADE[model] ?? []) {
          await extRef[c.model].updateMany({
            where: { [c.fk]: updated.id },
            data: { deletedAt: now },
          });
        }
        const gid = await resolveGarageId(base, model!, updated);
        await base.changeLog.create({
          data: {
            garageId: gid,
            entity: model!,
            entityId: updated.id,
            op: "UPDATE",
            payload: JSON.stringify(updated),
          },
        });
        return updated;
      } catch (e) {
        console.error("change-log: soft delete failed", model, args?.where?.id, e);
        throw e;
      }
    }

    // ---------- حذف گروهی → حذف نرم گروهی ----------
    const softMany = operation === "deleteMany";
    if (softMany) {
      // فقط حذف‌شده‌هایِ هنوز زنده — هم با نگاه برنامه سازگار است هم از ثبت دوباره می‌پرهیزد
      args.where = { ...(args.where ?? {}) };
      if (args.where.deletedAt === undefined) args.where.deletedAt = null;
    }

    // برای updateMany/deleteMany باید «قبل» از اجرا شناسه‌ها را بشناسیم
    let preIds: { id: string }[] = [];
    let preGarageId: string | null = null;
    if (operation === "updateMany" || softMany) {
      try {
        preIds = await base[model].findMany({
          where: args?.where ?? {},
          select: { id: true },
        });
        const where = args?.where ?? {};
        const parent = PARENT_FIELD[model];
        if (typeof where.garageId === "string") {
          preGarageId = where.garageId;
        } else if (parent && typeof where[parent.fk] === "string") {
          const pr = await base[parent.parent].findUnique({
            where: { id: where[parent.fk] },
            select: { garageId: true },
          });
          preGarageId = pr?.garageId ?? null;
        } else if (preIds[0]) {
          const row = await base[model].findUnique({ where: { id: preIds[0].id } });
          preGarageId = await resolveGarageId(base, model, row);
        }
      } catch (e) {
        console.error("change-log: pre-fetch failed", e);
      }
    }

    // createMany: تزریق شناسهٔ قطعی قبل از اجرا تا همگام‌سازی بتواند با همان id بازسازی کند
    let preparedMany: Record<string, unknown>[] | null = null;
    if (operation === "createMany") {
      try {
        const raw = args?.data;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const arr: any[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
        preparedMany = arr.map((d) => ({
          ...d,
          id: typeof d?.id === "string" && d.id ? d.id : randomUUID(),
        }));
        args.data = Array.isArray(raw) ? preparedMany : preparedMany[0];
      } catch (e) {
        console.error("change-log: createMany prepare failed", e);
      }
    }

    const result = softMany
      ? await base[model].updateMany({ where: args.where, data: { deletedAt: now } })
      : await query(args);

    try {
      const rows: ChangeRow[] = [];
      let garageId: string | null = preGarageId;
      switch (operation) {
        case "create":
        case "update":
        case "upsert":
        case "delete": {
          if (result?.id) {
            const op =
              operation === "upsert" ? "UPSERT" : operation.toUpperCase(); // CREATE | UPDATE | DELETE
            rows.push({ entityId: result.id, op, payload: JSON.stringify(result) });
          }
          break;
        }
        case "createMany": {
          if (preparedMany && preparedMany.length > 0) {
            if (!garageId) garageId = await resolveGarageId(base, model!, preparedMany[0]);
            // اسنپ‌شات کاملِ ردیف‌های واقعاً ساخته‌شده (با مقادیر پیش‌فرض نهایی)
            const created = await base[model].findMany({
              where: { id: { in: preparedMany.map((d) => String(d.id)) } },
            });
            for (const row of created) {
              rows.push({ entityId: row.id, op: "CREATE", payload: JSON.stringify(row) });
            }
          }
          break;
        }
        case "updateMany":
        case "deleteMany": {
          // اسنپ‌شات کامل بعد از اجرا — برای LWW دقیق در همگام‌سازی
          if (preIds.length > 0) {
            const updatedRows = await base[model].findMany({
              where: { id: { in: preIds.map((r) => r.id) } },
            });
            for (const row of updatedRows) {
              rows.push({ entityId: row.id, op: "UPDATE", payload: JSON.stringify(row) });
            }
          }
          break;
        }
      }
      for (const r of rows) {
        if (!garageId) {
          garageId = await resolveGarageId(base, model!, result);
        }
        await base.changeLog.create({
          data: {
            garageId,
            entity: model!,
            entityId: r.entityId,
            op: r.op,
            payload: r.payload,
          },
        });
      }
    } catch (e) {
      console.error("change-log: failed to record", model, operation, e);
    }
    return result;
  };

  // فیلتر خواندن: پنهان‌سازی حذف‌شده‌های نرم — مستقیم و تو در تو
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const readHandler = async (p: any) => {
    const { model, operation, args, query } = p as QueryParams;
    if (!model || !SYNC_MODELS.has(model) || !READ_OPS.has(operation ?? "")) return query(args);
    injectReadFilter(args);
    if (args?.include) filterNested(model, args.include);
    if (args?.select) filterNested(model, args.select);
    return query(args);
  };

  const extended = base.$extends({
    query: {
      $allModels: {
        create: writeHandler,
        createMany: writeHandler,
        update: writeHandler,
        updateMany: writeHandler,
        delete: writeHandler,
        deleteMany: writeHandler,
        upsert: writeHandler,
        findMany: readHandler,
        findFirst: readHandler,
        findFirstOrThrow: readHandler,
        findUnique: readHandler,
        findUniqueOrThrow: readHandler,
        count: readHandler,
        aggregate: readHandler,
        groupBy: readHandler,
      },
    },
  });
  extRef = extended;
  return extended as unknown as PrismaClient;
}
