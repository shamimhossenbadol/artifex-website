import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { AdminPageHeader, AdminPanel } from "@/components/admin/AdminPageHeader";
import { BannerList } from "@/components/admin/home/BannerList";
import { HeroForm } from "@/components/admin/home/HeroForm";
import { HeroSlides } from "@/components/admin/home/HeroSlides";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { requireAdmin } from "@/server/services/auth.service";
import { getHeroForEdit, listBanners, listHeroSlides } from "@/server/services/home-admin.service";
import { MAX_HERO_SLIDES } from "@/server/services/home.service";

export const metadata: Metadata = { title: "Homepage" };

const SECTION_TITLE = "text-ink text-[15px] font-semibold tracking-tight";

/** Homepage editor (07 §3.5): hero heading, hero photos (ADR-039, ADR-130) and promo banners. */
export default async function HomepageAdminPage() {
  await requireAdmin();
  const [hero, slides, banners] = await Promise.all([
    getHeroForEdit(),
    listHeroSlides(),
    listBanners(),
  ]);

  // Three clear sections, each a titled card (ADR-093); no intro or "Also on the homepage" notes.
  return (
    <>
      <AdminPageHeader title="Homepage" />
      <div className="grid max-w-4xl gap-8">
        <section aria-labelledby="hero-title" className="flex flex-col gap-3">
          <h2 id="hero-title" className={SECTION_TITLE}>
            Hero
          </h2>
          <HeroForm hero={hero} />
        </section>

        <AdminPanel
          title="Hero photos"
          hint={`Up to ${MAX_HERO_SLIDES} banner images, 2400 × 1200 px (2:1). The same image shows whole on phones and computers; on computers the menu sits over the top strip, so keep it calm. Saved instantly.`}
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
          <BannerList banners={banners} />
        </AdminPanel>
      </div>
    </>
  );
}
