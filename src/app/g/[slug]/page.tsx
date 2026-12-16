import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getSessionPortal } from "@/lib/portal-auth";
import { activeBookingsOf, garageToPortalDto, loadPortalData } from "@/lib/portal-data";
import PortalApp from "@/components/garageos/portal-app";
import GaragePublicPage from "@/components/garageos/garage-public";
import type { PortalData } from "@/lib/types";

export const dynamic = "force-dynamic";

// صفحه اختصاصی تعمیرگاه از طریق لینک عمومی /g/<slug>
// - بازدیدکننده (لینک اینستاگرام و...): اطلاعات همان تعمیرگاه + رزرو (ورود به پورتال یا فرم سریع)
// - مشتری واردشده: پورتال «قفل» روی همین تعمیرگاه — بقیه تعمیرگاه‌ها در فهرست رزرو دیده نمی‌شوند
// - پرسنل/مدیر: پیش‌نمایش فقط‌خواندنی صفحه عمومی
export default async function GarageBySlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = rawSlug.trim().toLowerCase();

  const garage = await db.garage.findUnique({
    where: { slug },
    include: { settings: { select: { logoData: true, logoMime: true, invoiceFooter: true } } },
  });
  if (!garage || garage.accessBlocked) notFound();

  const bookings = await activeBookingsOf(garage.id);
  const dto = garageToPortalDto(garage, bookings, garage.settings);

  const portal = await getSessionPortal();
  if (portal) {
    const data = await loadPortalData(portal);
    // قفل پورتال روی تعمیرگاه لینک: فقط همین تعمیرگاه قابل انتخاب و رزرو است
    const locked: PortalData = { ...data, garages: [dto] };
    return <PortalApp data={locked} focusGarage={dto} />;
  }

  const user = await getSessionUser();
  return (
    <GaragePublicPage
      slug={slug}
      garage={{
        name: garage.name,
        address: garage.address,
        phone: garage.phone,
        workStart: garage.workStart,
        workEnd: garage.workEnd,
        closedDays: garage.closedDays,
      }}
      days={dto.days}
      showCta={!user}
    />
  );
}
