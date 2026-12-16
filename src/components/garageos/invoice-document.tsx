"use client";

// سند فاکتور — نمای شیک و چاپی مشترک بین پنل تعمیرگاه و پورتال مشتری

import { Wrench } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ITEM_TYPE_LABELS } from "@/lib/labels";
import { toJalaliDisplay } from "@/lib/jalali";

export type InvoiceGarageInfo = {
  name: string;
  address?: string | null;
  phone?: string | null;
  logoData?: string | null;
  logoMime?: string | null;
};

export type InvoiceIntakeInfo = {
  number: string; // شماره پذیرش
  receivedAt: string; // ISO تاریخ پذیرش
  customerName: string;
  customerPhone: string;
  vehicleLabel: string;
  vehiclePlate?: string | null;
  mileageIn?: number | null;
  mileageOut?: number | null;
  items: {
    itemType: string;
    title: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }[];
  discount: number;
  paidAmount: number;
  invoiceNotes?: string | null;
};

function fa(n: number): string {
  return n.toLocaleString("fa-IR");
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-dashed border-stone-100 pb-1.5">
      <span className="shrink-0 text-xs text-stone-500">{label}</span>
      <span className="text-sm font-medium text-stone-800">{value}</span>
    </div>
  );
}

export function InvoiceDocument({
  garage,
  intake,
  footer,
  branding = false,
  platformPhone,
}: {
  garage: InvoiceGarageInfo;
  intake: InvoiceIntakeInfo;
  footer?: string | null;
  branding?: boolean;
  platformPhone?: string | null;
}) {
  const itemsTotal = intake.items.reduce((s, it) => s + it.totalPrice, 0);
  const payable = Math.max(itemsTotal - intake.discount, 0);
  const remaining = Math.max(payable - intake.paidAmount, 0);
  const logoSrc =
    garage.logoData && garage.logoMime
      ? `data:${garage.logoMime};base64,${garage.logoData}`
      : null;

  return (
    <div className="invoice-doc rounded-xl border bg-white p-6 shadow-sm">
      {/* سربرگ: لوگو + اطلاعات تعمیرگاه + عنوان فاکتور */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-stone-800 pb-4">
        <div className="flex items-center gap-3">
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoSrc}
              alt={`لوگوی ${garage.name}`}
              className="h-14 w-14 rounded-lg border bg-white object-contain"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-stone-900">
              <Wrench className="h-6 w-6 text-white" />
            </div>
          )}
          <div>
            <p className="text-base font-extrabold text-stone-900">{garage.name}</p>
            {garage.address && <p className="text-[11px] text-stone-500">{garage.address}</p>}
            {garage.phone && (
              <p dir="ltr" className="text-right text-[11px] tabular-nums text-stone-500">
                {garage.phone}
              </p>
            )}
          </div>
        </div>
        <div className="text-left">
          <p className="text-lg font-extrabold text-stone-900">فاکتور خدمات تعمیرات خودرو</p>
          <p className="mt-1 text-xs text-stone-500">
            شماره: <span dir="ltr">{intake.number}</span>
          </p>
          <p className="text-xs text-stone-500">
            تاریخ: {toJalaliDisplay(intake.receivedAt.slice(0, 10))}
          </p>
        </div>
      </div>

      {/* اطلاعات مشتری و خودرو */}
      <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
        <div className="space-y-1.5">
          <InfoRow label="مشتری" value={intake.customerName} />
          <InfoRow label="تلفن" value={intake.customerPhone} />
        </div>
        <div className="space-y-1.5">
          <InfoRow label="خودرو" value={intake.vehicleLabel} />
          <InfoRow
            label="پلاک"
            value={intake.vehiclePlate ? intake.vehiclePlate : "—"}
          />
          <InfoRow
            label="کیلومتر"
            value={
              [
                intake.mileageIn ? `ورود ${fa(intake.mileageIn)}` : null,
                intake.mileageOut ? `خروج ${fa(intake.mileageOut)}` : null,
              ]
                .filter(Boolean)
                .join(" — ") || "—"
            }
          />
        </div>
      </div>

      {/* جدول اقلام */}
      <div className="mt-4 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-stone-100">
              <TableHead className="text-xs">ردیف</TableHead>
              <TableHead className="text-xs">شرح خدمات / قطعات</TableHead>
              <TableHead className="text-xs">نوع</TableHead>
              <TableHead className="text-xs">تعداد</TableHead>
              <TableHead className="text-xs">قیمت واحد (تومان)</TableHead>
              <TableHead className="text-xs">مبلغ کل (تومان)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {intake.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-sm text-stone-400">
                  هنوز قلمی ثبت نشده است.
                </TableCell>
              </TableRow>
            ) : (
              intake.items.map((it, idx) => (
                <TableRow key={it.title + idx}>
                  <TableCell className="tabular-nums text-stone-500">{fa(idx + 1)}</TableCell>
                  <TableCell className="font-medium text-stone-800">{it.title}</TableCell>
                  <TableCell className="text-xs text-stone-500">
                    {ITEM_TYPE_LABELS[it.itemType] ?? it.itemType}
                  </TableCell>
                  <TableCell className="tabular-nums">{fa(it.quantity)}</TableCell>
                  <TableCell className="tabular-nums">{fa(it.unitPrice)}</TableCell>
                  <TableCell className="tabular-nums font-semibold">{fa(it.totalPrice)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* جمع‌بندی مالی */}
      <div className="mt-4 flex justify-start sm:justify-end">
        <div className="w-full max-w-xs space-y-1.5 rounded-lg border bg-stone-50 p-3">
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">جمع کل</span>
            <span className="font-semibold tabular-nums text-stone-800">{fa(itemsTotal)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">تخفیف</span>
            <span className="tabular-nums text-stone-800">{fa(intake.discount)}</span>
          </div>
          <div className="flex justify-between border-t border-dashed pt-1.5 text-sm">
            <span className="font-bold text-stone-800">قابل پرداخت</span>
            <span className="font-extrabold tabular-nums text-red-700">{fa(payable)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">پرداخت‌شده</span>
            <span className="tabular-nums text-stone-800">{fa(intake.paidAmount)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="font-bold text-stone-800">مانده</span>
            <span className="font-bold tabular-nums text-stone-900">{fa(remaining)}</span>
          </div>
        </div>
      </div>

      {/* توضیحات */}
      {intake.invoiceNotes && (
        <p className="mt-4 rounded-lg border border-dashed bg-stone-50 p-3 text-xs leading-6 text-stone-600">
          توضیحات: {intake.invoiceNotes}
        </p>
      )}

      {/* پایین فاکتور: امضا + متن دلخواه + برندینگ سایت */}
      <div className="mt-6 border-t border-dashed pt-3">
        <div className="flex items-end justify-between gap-4">
          <p className="text-[11px] text-stone-400">مهر و امضای تعمیرگاه</p>
          {footer && <p className="max-w-md text-left text-[11px] leading-5 text-stone-600">{footer}</p>}
        </div>
        {branding && (
          <p className="mt-3 text-center text-[10px] text-stone-400">
            صادرشده با سیستم مدیریت تعمیرگاه MyGarage
            {platformPhone ? ` — پشتیبانی سیستم: ${platformPhone}` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
