import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import type { HomeReviews as HomeReviewsData } from "@/server/services/review.service";
import { ReviewCard } from "./ReviewCard";
import { ReviewsCarousel } from "./ReviewsCarousel";
import { Stars } from "./Stars";

/**
 * Homepage "What our customers say" (ADR-104): the average rating, a manual carousel of featured
 * (else the latest 4–5★) reviews, and "View all reviews". Hidden until a review is approved.
 */
export function HomeReviews({ data }: { data: HomeReviewsData }) {
  if (data.reviews.length === 0) return null;
  const { summary } = data;
  return (
    <section aria-labelledby="reviews-title" className="reveal pt-8 md:py-24">
      <Container>
        {/* Phones (ADR-109): title, then the rating and count on their own line, with a round arrow
            button to all reviews on the right. From md: the text link "View all reviews". */}
        <div className="mb-6 flex items-end justify-between gap-4 md:mb-12">
          <div className="flex min-w-0 flex-col gap-2 md:gap-3">
            <p className="text-eyebrow text-walnut">Reviews</p>
            <h2 id="reviews-title" className="text-section">
              What our customers say
            </h2>
            {summary.count > 0 && (
              <p className="text-small text-ink-soft mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 md:mt-0">
                <span className="text-ink text-h3 leading-none font-semibold tabular-nums md:text-base">
                  {summary.average.toFixed(1)}
                </span>
                <Stars rating={summary.average} tone="gold" className="gap-1" />
                <span className="text-muted">
                  {summary.count} {summary.count === 1 ? "review" : "reviews"}
                </span>
              </p>
            )}
          </div>
          <Link
            href="/reviews"
            className="group border-line bg-surface text-ink shadow-card hover:border-ink inline-flex size-12 shrink-0 items-center justify-center rounded-full border transition-colors md:size-auto md:min-h-11 md:gap-2 md:rounded-none md:border-0 md:bg-transparent md:text-sm md:font-medium md:whitespace-nowrap md:underline-offset-4 md:shadow-none md:hover:underline"
          >
            <span className="sr-only md:not-sr-only">View all reviews</span>
            <ArrowRight
              aria-hidden
              strokeWidth={1.5}
              className="size-5 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5 md:size-4"
            />
          </Link>
        </div>
      </Container>
      <Container className="max-md:px-0">
        <ReviewsCarousel label="Customer reviews">
          {data.reviews.map((review) => (
            <ReviewCard key={review.id} review={review} clamp />
          ))}
        </ReviewsCarousel>
      </Container>
    </section>
  );
}
