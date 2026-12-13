import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoryTiles } from "@/components/home/CategoryTiles";
import { Hero } from "@/components/home/Hero";
import { LatestPosts } from "@/components/home/LatestPosts";
import { ProductRail } from "@/components/home/ProductRail";
import { PromoBanners } from "@/components/home/PromoBanners";
import { WhatsAppBand } from "@/components/home/WhatsAppBand";
import { HomeReviews } from "@/components/reviews/HomeReviews";
import { getContactLinks } from "@/components/site/contact-links";
import { Container } from "@/components/ui/Container";
import { JsonLd } from "@/components/ui/JsonLd";
import { Skeleton } from "@/components/ui/Skeleton";
import { toOpeningHoursSpecification } from "@/lib/opening-hours";
import { toMessengerUrl } from "@/lib/messenger";
import {
  absoluteImageUrl,
  localBusinessJsonLd,
  organizationJsonLd,
  websiteJsonLd,
} from "@/lib/seo";
import { getLatestPosts } from "@/server/services/blog.service";
import { getHomeReviews } from "@/server/services/review.service";
import {
  getCategoryRails,
  getHomeCategories,
  getHomeHero,
  getNewArrivals,
  getPromoBanners,
  getPromoPosition,
} from "@/server/services/home.service";
import { getSiteSettings } from "@/server/services/settings.service";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: { absolute: settings.defaultSeoTitle },
    description: settings.defaultSeoDescription,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      title: settings.defaultSeoTitle,
      description: settings.defaultSeoDescription,
      url: "/",
      // The admin's share image (Settings → SEO), else the logo mark.
      images: settings.ogImagePath
        ? [{ url: absoluteImageUrl(settings.ogImagePath), alt: settings.businessName }]
        : [{ url: "/logo-mark-512.png", width: 512, height: 512, alt: settings.businessName }],
    },
  };
}

async function HeroSection() {
  return <Hero hero={await getHomeHero()} />;
}

/** Everything below the hero, fetched in parallel; empty sections render nothing (F6). */
async function HomeSections() {
  const [settings, categories, newArrivals, categoryRails, banners, promoPosition, posts, reviews] =
    await Promise.all([
      getSiteSettings(),
      getHomeCategories(),
      getNewArrivals(),
      getCategoryRails(),
      getPromoBanners(),
      getPromoPosition(),
      getLatestPosts(3),
      getHomeReviews(),
    ]);
  const { phone, telHref, whatsappHref } = getContactLinks(settings);
  const sameAs = [settings.facebookUrl, settings.instagramUrl, settings.youtubeUrl].filter(
    (u): u is string => Boolean(u),
  );

  return (
    <>
      <JsonLd
        data={[
          organizationJsonLd({ name: settings.businessName, sameAs }),
          websiteJsonLd(settings.businessName),
          localBusinessJsonLd({
            name: settings.businessName,
            phone,
            email: settings.email,
            addressLine: settings.addressLine,
            city: settings.city,
            latitude: settings.latitude,
            longitude: settings.longitude,
            mapLinkUrl: settings.mapLinkUrl,
            sameAs,
            openingHoursSpecification: toOpeningHoursSpecification(settings.openingHours),
          }),
        ]}
      />
      {/* Banner position is the admin's choice (ADR-141). */}
      {promoPosition === "after-hero" && (
        <PromoBanners banners={banners} className="pt-4 md:pt-10 md:pb-0" />
      )}
      <CategoryTiles
        categories={categories}
        className={
          promoPosition === "after-categories" && banners.length > 0 ? "md:pb-10" : undefined
        }
      />
      {promoPosition === "after-categories" && (
        <PromoBanners banners={banners} className="md:pt-0 md:pb-24" />
      )}
      <ProductRail
        id="new-arrivals"
        title="New arrivals"
        products={newArrivals}
        link={{ href: "/products", label: "View all" }}
        tinted
      />
      {/* One rail per category with products (ADR-072), in the admin's category order. */}
      {categoryRails.map((rail) => (
        <ProductRail
          key={rail.slug}
          id={`rail-${rail.slug}`}
          title={rail.name}
          products={rail.products}
          link={{ href: rail.href, label: "View all" }}
          // Stacked rails: half the usual desktop padding so they don't drift apart.
          className="md:py-12"
        />
      ))}
      <HomeReviews data={reviews} />
      {promoPosition === "bottom" && <PromoBanners banners={banners} />}
      <WhatsAppBand
        whatsappHref={whatsappHref}
        messengerHref={toMessengerUrl(settings.facebookUrl)}
        phone={phone}
        telHref={telHref}
      />
      <LatestPosts posts={posts} />
    </>
  );
}

function HeroSkeleton() {
  return (
    // Phones: a plain block the size of the photos-only band (ADR-089).
    <div
      aria-hidden
      className="max-md:bg-sand flex min-h-[60vw] items-end md:min-h-[68vh] md:items-center"
    >
      <Container className="py-16 max-md:hidden">
        <Skeleton className="h-4 w-40 md:mx-auto" />
        <Skeleton className="mt-6 h-14 w-full max-w-2xl md:mx-auto md:h-20" />
        <Skeleton className="mt-6 h-12 w-64 md:mx-auto" />
      </Container>
    </div>
  );
}

function SectionsSkeleton() {
  return (
    <Container aria-hidden className="py-16">
      <Skeleton className="h-8 w-56" />
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/5]" />
        ))}
      </div>
    </Container>
  );
}

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<HeroSkeleton />}>
        <HeroSection />
      </Suspense>
      {/* Phones: one 32 px gap between sections (each adds only top padding, ADR-053); this
          closes the last one before the footer. */}
      <div className="pb-8 md:pb-0">
        <Suspense fallback={<SectionsSkeleton />}>
          <HomeSections />
        </Suspense>
      </div>
      {/* The homepage has the help card and contact buttons, so the floating buttons hide on phones. */}
      <span hidden data-hide-whatsapp-fab />
    </>
  );
}
