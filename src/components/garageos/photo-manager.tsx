"use client";

// مدیریت عکس‌های پذیرش: آپلود (سمت تعمیرگاه) + گالری با بزرگ‌نمایی (مشترک)

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Info, Loader2, Trash2, X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deletePhoto, uploadPhotos } from "@/app/actions";
import { getPhotoData } from "@/app/portal-actions";
import type { PortalPhotoDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

/** تغییر اندازه فایل تصویر در مرورگر و ساخت بندانگشتی */
async function resizeImage(
  file: File
): Promise<{ data: string; thumb: string; mime: string } | null> {
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("read-failed"));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("decode-failed"));
      image.src = dataUrl;
    });
    const makeCanvas = (maxSize: number, quality: number): string => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas-failed");
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
    };
    return {
      data: makeCanvas(1280, 0.82),
      thumb: makeCanvas(320, 0.7),
      mime: "image/jpeg",
    };
  } catch {
    return null;
  }
}

/** گالری نمایش‌only با بزرگ‌نمایی — در پنل تعمیرگاه و پورتال مشتری */
export function PhotoGallery({
  photos,
  canDelete,
}: {
  photos: PortalPhotoDTO[];
  canDelete?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [full, setFull] = useState<{ mime: string; data: string; caption: string | null } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function open(photo: PortalPhotoDTO) {
    if (full || loadingId) return;
    setLoadingId(photo.id);
    const result = await getPhotoData(photo.id);
    setLoadingId(null);
    if (result.ok && result.mime && result.data) {
      setFull({ mime: result.mime, data: result.data, caption: result.caption ?? photo.caption });
    } else {
      toast({ title: "خطا", description: result.message ?? "دریافت عکس ناموفق بود.", variant: "destructive" });
    }
  }

  async function remove(photo: PortalPhotoDTO) {
    if (!canDelete || deletingId) return;
    setDeletingId(photo.id);
    const result = await deletePhoto(photo.id);
    setDeletingId(null);
    if (result.ok) {
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {photos.map((p) => (
          <div key={p.id} className="group relative overflow-hidden rounded-lg border bg-stone-50">
            <button
              type="button"
              onClick={() => open(p)}
              className="block w-full cursor-zoom-in"
              title={p.caption ?? "بزرگ‌نمایی"}
            >
              <img
                src={`data:${p.mime};base64,${p.thumb}`}
                alt={p.caption ?? "عکس خودرو"}
                className="h-24 w-full object-cover"
              />
            </button>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/20">
              {loadingId === p.id && <Loader2 className="h-5 w-5 animate-spin text-white" />}
            </div>
            <div className="absolute bottom-1 left-1 flex gap-1">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-black/50 text-white opacity-0 transition group-hover:opacity-100">
                <ZoomIn className="h-3.5 w-3.5" />
              </span>
            </div>
            {canDelete && (
              <Button
                variant="outline"
                size="sm"
                className="absolute right-1 top-1 h-6 w-6 border-red-200 bg-white/90 p-0 text-red-600 hover:bg-red-50"
                onClick={() => remove(p)}
                disabled={deletingId !== null}
                title="حذف عکس"
              >
                {deletingId === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              </Button>
            )}
            {p.caption && (
              <p className="truncate px-1.5 py-1 text-[10px] text-stone-500">{p.caption}</p>
            )}
          </div>
        ))}
      </div>

      <Dialog open={!!full} onOpenChange={(v) => !v && setFull(null)}>
        <DialogContent className="max-w-3xl" dir="rtl">
          <DialogHeader>
            <DialogTitle>{full?.caption ?? "عکس خودرو"}</DialogTitle>
          </DialogHeader>
          {full && (
            <img
              src={`data:${full.mime};base64,${full.data}`}
              alt={full.caption ?? "عکس خودرو"}
              className="max-h-[70vh] w-full rounded-lg object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** بخش آپلود و مدیریت عکس در جزئیات پذیرش (سمت تعمیرگاه) */
export function PhotoManager({ intakeId, photos }: { intakeId: string; photos: PortalPhotoDTO[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState("");

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    const items: { data: string; thumb: string; mime: string; caption?: string }[] = [];
    let skipped = 0;
    for (const file of Array.from(files).slice(0, 10)) {
      const resized = await resizeImage(file);
      if (resized) items.push({ ...resized, caption: caption.trim() || undefined });
      else skipped++;
    }
    if (items.length === 0) {
      setBusy(false);
      toast({
        title: "خطا",
        description: "هیچ تصویری قابل پردازش نبود. از JPG یا PNG استفاده کنید.",
        variant: "destructive",
      });
      return;
    }
    const result = await uploadPhotos(intakeId, items);
    setBusy(false);
    setCaption("");
    if (inputRef.current) inputRef.current.value = "";
    if (result.ok) {
      toast({
        title: "انجام شد",
        description: result.message + (skipped > 0 ? ` (${skipped.toLocaleString("fa-IR")} فایل نادیده گرفته شد)` : ""),
      });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm no-print">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-stone-800">عکس‌های خودرو</h2>
        <div className="flex items-center gap-2">
          <Input
            className="h-9 w-44"
            placeholder="عنوان عکس (اختیاری)"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            disabled={busy}
          />
          <Button
            size="sm"
            className="bg-red-600 hover:bg-red-700"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            افزودن عکس
          </Button>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <p className="mb-3 text-xs text-stone-400">
        عکس‌ها هنگام ارسال فشرده می‌شوند (حداکثر ۱۰ عکس در هر بار). مشتری این عکس‌ها را در پورتال خود می‌بیند.
      </p>
      <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
        <span>
          <b>توجه:</b> تصاویر خودرو پس از <b>۱ ماه</b> به‌صورت خودکار از سامانه حذف می‌شوند تا فضای
          ذخیره‌سازی اشغال نشود. اگر عکسی برای شما مهم است (مثلاً مستندسازی خسارت یا مدارک)، پیش از
          پایان یک ماه خودتان آن را دانلود و نگه‌داری کنید.
        </span>
      </div>
      {photos.length === 0 ? (
        <p className="rounded-lg border border-dashed py-6 text-center text-sm text-stone-400">
          هنوز عکسی ثبت نشده است.
        </p>
      ) : (
        <PhotoGallery photos={photos} canDelete />
      )}
    </div>
  );
}
