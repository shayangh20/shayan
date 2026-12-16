"use client";

// انبار قطعات و خدمات تعمیرگاه — ذخیره یک‌بار، انتخاب سریع در فاکتور بعدی

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, Field, Money, ConfirmDialog, AmountInput } from "@/components/garageos/shared";
import { createPart, updatePart, deletePart } from "@/app/actions";
import { ITEM_TYPE_LABELS } from "@/lib/labels";
import type { GarageData, PartDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

const emptyForm = { kind: "PART", title: "", unitPrice: "", note: "" };

export function PartsView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PartDTO | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PartDTO | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return data.parts;
    return data.parts.filter((p) => p.title.includes(q) || (p.note ?? "").includes(q));
  }, [data.parts, search]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm });
    setDialogOpen(true);
  }

  function openEdit(p: PartDTO) {
    setEditing(p);
    setForm({
      kind: p.kind,
      title: p.title,
      unitPrice: String(p.unitPrice),
      note: p.note ?? "",
    });
    setDialogOpen(true);
  }

  async function submit() {
    if (!form.title.trim()) {
      toast({ title: "خطا", description: "نام قطعه/خدمت را وارد کنید.", variant: "destructive" });
      return;
    }
    setBusy(true);
    const payload = {
      title: form.title,
      kind: form.kind,
      unitPrice: form.unitPrice || "0",
      note: form.note,
    };
    const result = editing ? await updatePart({ id: editing.id, ...payload }) : await createPart(payload);
    setBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDialogOpen(false);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function doDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    const result = await deletePart(deleteTarget.id);
    setDeleteBusy(false);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      setDeleteTarget(null);
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-800">انبار قطعات و خدمات</h1>
          <p className="mt-1 text-sm text-stone-500">
            قطعه‌ها و خدمات پرتکرار را یک‌بار ذخیره کنید تا هنگام صدور فاکتور فقط انتخابشان کنید.
          </p>
        </div>
        <Button className="bg-red-600 hover:bg-red-700" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          قطعه یا خدمت جدید
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <Input
          className="pr-9"
          placeholder="جست‌وجو بر اساس نام یا یادداشت..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="custom-scrollbar overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>نام</TableHead>
                <TableHead>نوع</TableHead>
                <TableHead>قیمت واحد</TableHead>
                <TableHead>یادداشت</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
                    <EmptyState
                      title="هنوز قطعه‌ای ذخیره نشده"
                      description="با دکمه «قطعه یا خدمت جدید» اولین مورد را ثبت کنید."
                    />
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-semibold text-stone-800">{p.title}</TableCell>
                  <TableCell>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        p.kind === "PART"
                          ? "bg-orange-100 text-orange-800"
                          : "bg-teal-100 text-teal-800"
                      }`}
                    >
                      {ITEM_TYPE_LABELS[p.kind] ?? p.kind}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Money value={p.unitPrice} />
                  </TableCell>
                  <TableCell className="max-w-52 truncate text-xs text-stone-500" title={p.note ?? ""}>
                    {p.note || "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                        ویرایش
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50"
                        onClick={() => setDeleteTarget(p)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "ویرایش قطعه/خدمت" : "قطعه یا خدمت جدید"}</DialogTitle>
            <DialogDescription>این موارد در فاکتورها قابل انتخاب سریع هستند.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="نوع">
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="PART">قطعه مصرفی</SelectItem>
                  <SelectItem value="SERVICE">خدمت / اجرت</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="نام *">
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="مثلاً لنت ترمز جلو / تعویض روغن"
              />
            </Field>
            <Field label="قیمت واحد (تومان)">
              <AmountInput
                value={form.unitPrice}
                onChange={(v) => setForm({ ...form, unitPrice: v })}
                placeholder="2500000"
              />
            </Field>
            <Field label="یادداشت">
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="مثلاً برند specific یا موجودی انبار"
              />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            <Button className="bg-red-600 hover:bg-red-700" onClick={submit} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              ذخیره
            </Button>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={busy}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="حذف از انبار"
        description={`«${deleteTarget?.title ?? ""}» از انبار حذف شود؟ فاکتورهای قبلی تغییری نمی‌کنند.`}
        onConfirm={doDelete}
        busy={deleteBusy}
      />
    </div>
  );
}
