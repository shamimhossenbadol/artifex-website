import { ArrowRight, PenLine } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PRODUCT_PAGE_REVIEWS } from "@/lib/reviews";
import type { ProductReviews as ProductReviewsData } from "@/server/services/review.service";
import { RatingSummary } from "./RatingSummary";
import { ReviewCard } from "./ReviewCard";

/**
 * Reviews of this product on its page (ADR-104): the summary, the latest six, "See all" when
 * there are more, and "Write a review" for this piece. Hidden until one is approved.
 */
export function ProductReviews({ slug, data }: { slug: string; data: ProductReviewsData }) {
  if (data.reviews.length === 0) return null;
  const { summary } = data;
  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className="border-line mt-6 scroll-mt-24 border-t pt-6 md:mt-12 md:pt-10"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="reviews-heading" className="text-h2 mb-6">
            Reviews
          </h2>
          <RatingSummary summary={summary} />
        </div>
        <ButtonLink
          href={`/review?product=${slug}`}
          variant="secondary"
          className="shrink-0 self-start md:self-end"
        >
          <PenLine aria-hidden strokeWidth={1.5} className="size-4" />
          Write a review
        </ButtonLink>
      </div>
      <ul className="mt-8 grid gap-4 md:mt-10 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
        {data.reviews.map((review) => (
          <li key={review.id}>
            <ReviewCard review={review} showProduct={false} />
          </li>
        ))}
      </ul>
      {summary.count > PRODUCT_PAGE_REVIEWS && (
        <Link
          href={`/reviews?product=${slug}`}
          className="group text-ink mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
        >
          See all {summary.count} reviews
          <ArrowRight
            aria-hidden
            strokeWidth={1.5}
            className="size-4 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5"
          />
        </Link>
      )}
    </section>
  );
}
