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
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-12">
          <div className="flex min-w-0 flex-col gap-2 md:gap-3">
            <p className="text-eyebrow text-walnut">Reviews</p>
            <h2 id="reviews-title" className="text-section">
              What our customers say
            </h2>
            {summary.count > 0 && (
              <p className="text-small text-ink-soft flex items-center gap-2">
                <Stars rating={summary.average} />
                <span>
                  <span className="text-ink font-semibold tabular-nums">
                    {summary.average.toFixed(1)}
                  </span>{" "}
                  from {summary.count} {summary.count === 1 ? "review" : "reviews"}
                </span>
              </p>
            )}
          </div>
          <Link
            href="/reviews"
            className="group text-ink -mb-2.5 inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium whitespace-nowrap underline-offset-4 hover:underline md:mb-0"
          >
            View all reviews
            <ArrowRight
              aria-hidden
              strokeWidth={1.5}
              className="size-4 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5"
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
