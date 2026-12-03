import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Gallery } from "@/components/product/Gallery";
import { ProductVideo } from "@/components/product/ProductVideo";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { Stars } from "@/components/reviews/Stars";
import { OptionPricing } from "@/components/product/OptionPricing";
import { ProductGrid } from "@/components/product/ProductGrid";
import { CustomQuoteCard } from "@/components/product/CustomQuoteCard";
import { ProductInquiry } from "@/components/product/ProductInquiry";
import { PreviewBanner } from "@/components/site/PreviewBanner";
import { TrackProductView } from "@/components/site/SiteTracker";
import { SectionHeading } from "@/components/site/SectionHeading";
import { getContactLinks } from "@/components/site/contact-links";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Container } from "@/components/ui/Container";
import { JsonLd } from "@/components/ui/JsonLd";
import { Markdown } from "@/components/ui/Markdown";
import { Price } from "@/components/ui/Price";
import { Skeleton } from "@/components/ui/Skeleton";
import { getPriceInfo, lowestPrice, priceText, type PriceInfo } from "@/lib/format";
import { productMessengerRef, toMessengerUrl } from "@/lib/messenger";
import {
  absoluteImageUrl,
  absoluteUrl,
  breadcrumbJsonLd,
  productJsonLd,
  videoJsonLd,
} from "@/lib/seo";
import { slugSchema } from "@/lib/validation/catalog";
import {
  getProductBySlug,
  getProductPreview,
  getRelatedProducts,
  type ProductDetailVM,
} from "@/server/services/catalog.service";
import { isAdminPreview } from "@/server/services/preview.service";
import { getProductReviews } from "@/server/services/review.service";
import { getSiteSettings } from "@/server/services/settings.service";

type Props = PageProps<"/products/[slug]">;

async function loadProduct(
  params: Props["params"],
  preview: boolean,
): Promise<ProductDetailVM | null> {
  const { slug } = await params;
  if (!slugSchema.safeParse(slug).success) return null;
  // Draft preview (F1.2) is uncached and only for a signed-in admin.
  return preview ? getProductPreview(slug) : getProductBySlug(slug);
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const preview = await isAdminPreview(searchParams);
  const product = await loadProduct(params, preview);
  if (!product) return { title: "Product not found", robots: { index: false } };
  const primary = product.images[0];
  return {
    ...(preview ? { robots: { index: false, follow: false } } : {}),
    title: product.seoTitle ?? `${product.title} — ${product.category.name}`,
    description: product.shortDescription,
    alternates: { canonical: product.href },
    openGraph: {
      type: "website",
      // Link previews (Facebook, WhatsApp) use the SEO fields too when they're set (ADR-059).
      title: product.seoTitle ?? product.title,
      description: product.shortDescription,
      url: product.href,
      ...(primary ? { images: [{ url: absoluteImageUrl(primary.path), alt: primary.alt }] } : {}),
    },
  };
}

function priceLabel(info: PriceInfo): string {
  // No fixed price: the mobile bar and the {price} placeholder say "Custom quote" (ADR-063).
  return priceText(info) ?? "Custom quote";
}

async function ProductDetail({ params, searchParams }: Props) {
  const preview = await isAdminPreview(searchParams);
  const [product, settings] = await Promise.all([loadProduct(params, preview), getSiteSettings()]);
  if (!product) notFound();
  const reviews = await getProductReviews(product.id, product.slug);
  const { phone, telHref } = getContactLinks(settings);
  const hasWhatsApp = settings.whatsappNumber.replace(/\D/g, "").length >= 8;
  const hasOptions = product.hasPriceOptions && product.priceOptions.length > 0;
  const inquiry = {
    whatsappNumber: hasWhatsApp ? settings.whatsappNumber : null,
    template: settings.whatsappProductTemplate,
    business: settings.businessName,
    productTitle: product.title,
    productUrl: absoluteUrl(product.href),
    phone,
    telHref,
    messengerHref: toMessengerUrl(settings.facebookUrl, productMessengerRef(product.slug)),
  };
  const madeToOrder = product.isMadeToOrder && (
    <div className="text-small mt-4 flex flex-col items-start gap-1.5">
      <Badge>Made to order</Badge>
      <p>Sizes and finishes can be tailored to your space.</p>
    </div>
  );

  // The JSON-LD SKU comes from an optional "SKU" specification row (ADR-059).
  const specByLabel = (label: string) =>
    product.specs.find((s) => s.label.trim().toLowerCase() === label);
  const price = getPriceInfo(product.regularPrice, product.discountPrice, product.maxPrice);

  return (
    <>
      {preview && <PreviewBanner editHref={`/admin/products/${product.id}`} />}
      {!preview && (
        <TrackProductView slug={product.slug} name={product.title} price={lowestPrice(price)} />
      )}
      <JsonLd
        data={[
          productJsonLd({
            title: product.title,
            description: product.shortDescription,
            path: product.href,
            sku: specByLabel("sku")?.value ?? null,
            categoryName: product.category.name,
            regularPrice: product.regularPrice,
            discountPrice: product.discountPrice,
            maxPrice: product.maxPrice,
            isMadeToOrder: product.isMadeToOrder,
            imagePaths: product.images.map((i) => i.path),
            options: product.hasPriceOptions ? product.priceOptions : undefined,
            reviews: {
              average: reviews.summary.average,
              count: reviews.summary.count,
              items: reviews.reviews,
            },
          }),
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: product.category.name, path: product.category.href },
            { name: product.title, path: product.href },
          ]),
          ...(product.youtubeVideoId
            ? [
                videoJsonLd({
                  videoId: product.youtubeVideoId,
                  name: product.title,
                  description: product.shortDescription,
                  uploadDate: product.publishedAt ?? product.updatedAt,
                }),
              ]
            : []),
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <Gallery images={product.images} title={product.title} />
        </div>

        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            {/* Phones skip the visible path (ADR-065); the BreadcrumbList JSON-LD stays for search. */}
            <Breadcrumbs
              hideOnPhones
              items={[
                { label: "Home", href: "/" },
                { label: product.category.name, href: product.category.href },
                { label: product.title },
              ]}
            />
            <h1 className="text-h1 md:mt-4">{product.title}</h1>
            {reviews.summary.count > 0 && (
              <a
                href="#reviews"
                className="text-small text-ink-soft hover:text-ink mt-2 inline-flex min-h-11 items-center gap-2 underline-offset-4 hover:underline"
              >
                <Stars rating={reviews.summary.average} />
                <span>
                  <span className="text-ink font-semibold tabular-nums">
                    {reviews.summary.average.toFixed(1)}
                  </span>
                  {" · "}
                  {reviews.summary.count} {reviews.summary.count === 1 ? "review" : "reviews"}
                </span>
              </a>
            )}
            {hasOptions ? (
              // ADR-103: choose a set; the price and the inquiry message follow the choice.
              <OptionPricing
                options={product.priceOptions}
                legend={product.category.slug === "sofas" ? "Choose a set" : "Choose an option"}
                inquiry={inquiry}
              >
                {madeToOrder}
              </OptionPricing>
            ) : (
              <>
                {price.kind === "onRequest" ? (
                  // No fixed price (most made-to-order pieces): a quote card replaces "Price on
                  // request" and the Made to order badge (ADR-063).
                  <CustomQuoteCard className="mt-5" />
                ) : (
                  <Price
                    regularPrice={product.regularPrice}
                    discountPrice={product.discountPrice}
                    maxPrice={product.maxPrice}
                    showBadge
                    className="mt-4"
                  />
                )}
                {price.kind !== "onRequest" && madeToOrder}

                <ProductInquiry
                  {...inquiry}
                  priceLabel={priceLabel(price)}
                  quote={price.kind === "onRequest"}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* ADR-061: the description starts right under the rule, with no visible heading. Phones
          (ADR-068): 24 px above and below the rule, before Specifications and before related. */}
      <div className="border-line mt-6 grid gap-6 border-t pt-6 md:mt-12 md:gap-10 md:pt-10 lg:grid-cols-12 lg:gap-12">
        {product.description.trim() && (
          <section aria-labelledby="description" className="lg:col-span-7">
            <h2 id="description" className="sr-only">
              Description
            </h2>
            <Markdown>{product.description}</Markdown>
          </section>
        )}
        {product.specs.length > 0 && (
          <section aria-labelledby="specifications" className="lg:col-span-5">
            <h2 id="specifications" className="text-h2 mb-6">
              Specifications
            </h2>
            <dl className="divide-line border-line divide-y border-y">
              {product.specs.map((spec) => (
                <div
                  key={spec.id}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-3"
                >
                  <dt className="text-small text-muted">{spec.label}</dt>
                  <dd className="text-ink">{spec.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      {/* ADR-102: an optional video, loaded only when tapped. Full-bleed on phones. */}
      {product.youtubeVideoId && (
        <section
          aria-labelledby="video"
          className="border-line mt-6 border-t pt-6 md:mt-12 md:pt-10"
        >
          <h2 id="video" className="text-h2 mb-4 md:mb-6">
            Watch it
          </h2>
          <div className="-mx-4 sm:-mx-6 md:mx-auto md:max-w-4xl">
            <ProductVideo videoId={product.youtubeVideoId} title={product.title} />
          </div>
        </section>
      )}

      <ProductReviews slug={product.slug} data={reviews} />

      <Suspense fallback={null}>
        <RelatedProducts productId={product.id} categoryId={product.category.id} />
      </Suspense>
    </>
  );
}

async function RelatedProducts({
  productId,
  categoryId,
}: {
  productId: number;
  categoryId: number;
}) {
  const related = await getRelatedProducts(productId, categoryId);
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="related" className="reveal mt-6 md:mt-14">
      <SectionHeading id="related" title="You may also like" />
      <ProductGrid products={related} preloadFirst={0} />
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading product"
      className="grid gap-8 lg:grid-cols-12 lg:gap-12"
    >
      <Skeleton className="-mx-4 aspect-square sm:-mx-6 lg:col-span-7 lg:mx-0" />
      <div className="flex flex-col gap-4 lg:col-span-5">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-6 w-32" />
        <Skeleton className="mt-6 h-13 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

export default function ProductPage({ params, searchParams }: Props) {
  return (
    <Container className="pt-0 pb-6 md:py-10">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductDetail params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
