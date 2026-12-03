import { PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { ReviewCard } from "@/components/reviews/ReviewCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Container } from "@/components/ui/Container";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { reviewListQuerySchema } from "@/lib/reviews";
import { listReviews } from "@/server/services/review.service";

const TITLE = "Customer reviews";

function hrefFor(page: number, product?: string): string {
  const params = new URLSearchParams();
  if (product) params.set("product", product);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/reviews?${qs}` : "/reviews";
}

export async function generateMetadata({ searchParams }: PageProps<"/reviews">): Promise<Metadata> {
  const { page, product } = reviewListQuerySchema.parse(await searchParams);
  return {
    title: page > 1 ? `${TITLE} (page ${page})` : TITLE,
    description:
      "What families across Dhaka say about their Artifex furniture: real, checked reviews of our sofas, beds, dining sets and service.",
    alternates: { canonical: hrefFor(page, product) },
    // Per-product views are thin copies of the product page's reviews.
    ...(product ? { robots: { index: false, follow: true } } : {}),
  };
}

async function Reviews({ searchParams }: Pick<PageProps<"/reviews">, "searchParams">) {
  const { page, product } = reviewListQuerySchema.parse(await searchParams);
  const listing = await listReviews(page, product);
  if (product && !listing.product) notFound();
  if (page > listing.pageCount) notFound();
  const writeHref = listing.product ? `/review?product=${listing.product.slug}` : "/review";

  return (
    <>
      <header className="border-line flex flex-col gap-8 border-b pb-10 md:flex-row md:items-end md:justify-between md:pb-14">
        <div>
          <p className="text-eyebrow text-walnut">Reviews</p>
          <h1 className="text-h1 mt-3">
            {listing.product ? `Reviews of ${listing.product.title}` : "What our customers say"}
          </h1>
          {listing.product && (
            <p className="text-body text-ink-soft mt-3">
              <Link href={listing.product.href} className="underline underline-offset-4">
                View the product
              </Link>
              {" · "}
              <Link href="/reviews" className="underline underline-offset-4">
                All reviews
              </Link>
            </p>
          )}
          {listing.summary.count > 0 && (
            <div className="mt-8">
              <RatingSummary summary={listing.summary} />
            </div>
          )}
        </div>
        <ButtonLink
          href={writeHref}
          variant="secondary"
          className="shrink-0 self-start md:self-end"
        >
          <PenLine aria-hidden strokeWidth={1.5} className="size-4" />
          Write a review
        </ButtonLink>
      </header>

      {listing.reviews.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-h3">No reviews yet.</p>
          <p className="text-body text-ink-soft mt-3">Be the first to share your experience.</p>
        </div>
      ) : (
        <ul className="mt-10 grid gap-4 md:mt-14 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
          {listing.reviews.map((review) => (
            <li key={review.id}>
              <ReviewCard review={review} showProduct={!listing.product} />
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={listing.page}
        pageCount={listing.pageCount}
        hrefFor={(p) => hrefFor(p, product)}
      />
    </>
  );
}

function ReviewsSkeleton() {
  return (
    <div aria-hidden>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-4 h-12 w-80 max-w-full" />
      <Skeleton className="mt-8 h-24 w-96 max-w-full" />
      <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-64" />
        ))}
      </div>
    </div>
  );
}

export default function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  return (
    <Container className="pt-4 pb-12 md:py-12">
      <Breadcrumbs hideOnPhones items={[{ label: "Home", href: "/" }, { label: TITLE }]} />
      <div className="md:mt-8">
        <Suspense fallback={<ReviewsSkeleton />}>
          <Reviews searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}
