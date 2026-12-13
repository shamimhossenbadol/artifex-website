import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { cn } from "@/lib/utils";
import type { PromoBannerVM } from "@/server/services/home.service";

/**
 * 1–2 wide promo banners (05 §3, F6); hidden when none are active and in date. The image alone
 * (ADR-093): 16:9 on phones (ADR-089), 2:1 from md.
 */
export function PromoBanners({
  banners,
  className,
}: {
  banners: PromoBannerVM[];
  /** Spacing for where the admin placed the banners (ADR-141). */
  className?: string;
}) {
  if (banners.length === 0) return null;
  return (
    <section aria-label="Offers" className={cn("reveal pt-8 md:py-12", className)}>
      <Container className={cn("grid gap-4 md:gap-6", banners.length > 1 && "md:grid-cols-2")}>
        {banners.map((banner) => {
          const content = (
            <>
              <Image
                src={banner.imagePath}
                alt={banner.imageAlt}
                fill
                sizes={banners.length > 1 ? "(min-width:768px) 50vw, 100vw" : "100vw"}
                className="object-cover transition-transform duration-500 ease-out motion-safe:md:group-hover:scale-[1.02]"
              />
              {/* Image only on every screen (ADR-093; phones since ADR-089): no scrim or text. The
                  image's alt text names the banner and its link. */}
            </>
          );
          const classes =
            "group bg-sand relative block aspect-[16/9] overflow-hidden md:aspect-[2/1]";
          return banner.linkHref ? (
            <Link key={banner.id} href={banner.linkHref} className={classes}>
              {content}
            </Link>
          ) : (
            <div key={banner.id} className={classes}>
              {content}
            </div>
          );
        })}
      </Container>
    </section>
  );
}
