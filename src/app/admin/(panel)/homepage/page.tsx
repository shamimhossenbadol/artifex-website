import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { BannerList } from "@/components/admin/home/BannerList";
import { HeroSlides } from "@/components/admin/home/HeroSlides";
import { PromoPositionPicker } from "@/components/admin/home/PromoPositionPicker";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { requireAdmin } from "@/server/services/auth.service";
import {
  getPromoPositionForEdit,
  listBanners,
  listHeroSlides,
} from "@/server/services/home-admin.service";
import { MAX_HERO_SLIDES } from "@/server/services/home.service";

export const metadata: Metadata = { title: "Homepage" };

/**
 * Homepage editor (07 §3.5): the slider (ADR-039, ADR-130; 2:1 previews and up to 6 slides since
 * ADR-141) and the promo banners with their position. The page-heading form is gone (ADR-141): the
 * stored heading stays the slider's screen-reader <h1>.
 */
export default async function HomepageAdminPage() {
  await requireAdmin();
  const [slides, banners, position] = await Promise.all([
    listHeroSlides(),
    listBanners(),
    getPromoPositionForEdit(),
  ]);

  return (
    <>
      <AdminPageHeader title="Homepage" />
      <div className="grid max-w-4xl gap-8">
        <AdminPanel
          title="Slider"
          hint="2:1 banners, 2400 × 1200 px, shown whole on every screen. On computers the menu sits over the shaded top strip. Saved instantly."
        >
          <HeroSlides slides={slides} max={MAX_HERO_SLIDES} />
        </AdminPanel>

        <AdminPanel
          title="Promo banners"
          hint="Image only. Up to two live banners show, in this order."
          action={
            <ButtonLink href="/admin/homepage/banners/new" variant="secondary">
              <Plus aria-hidden strokeWidth={1.5} className="size-4" />
              New banner
            </ButtonLink>
          }
        >
          <div className="flex flex-col gap-6">
            <PromoPositionPicker position={position} />
            <BannerList banners={banners} />
          </div>
        </AdminPanel>
      </div>
    </>
  );
}
