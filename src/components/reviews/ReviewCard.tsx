import { Quote } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ReviewVM } from "@/server/services/review.service";
import { Stars } from "./Stars";

/**
 * One review (ADR-104, restyled ADR-108): a soft white card with the card shadow, a large pale
 * quote mark in the corner, gold stars, the words in the serif face, then the reviewer with a
 * walnut monogram ringed in sand, the product (linked while it's live) and the date. Plain text
 * only: messages are rendered escaped, line breaks kept.
 */
export function ReviewCard({
  review,
  clamp = false,
  showProduct = true,
  className,
}: {
  review: ReviewVM;
  /** Carousel cards keep an even height; the full text is on /reviews. */
  clamp?: boolean;
  showProduct?: boolean;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "border-line/70 bg-surface shadow-card hover:shadow-lift relative isolate flex h-full flex-col overflow-hidden rounded-md border p-6 transition-shadow duration-300 md:p-8",
        className,
      )}
    >
      <Quote
        aria-hidden
        strokeWidth={0}
        className="fill-sand absolute -top-1 right-4 -z-10 size-20 md:right-6 md:size-24"
      />
      <Stars rating={review.rating} tone="gold" className="gap-1" />
      <blockquote className="mt-5 flex-1">
        <p
          className={cn(
            "text-h3 text-ink font-medium whitespace-pre-line",
            clamp && "line-clamp-6",
          )}
        >
          {review.message}
        </p>
      </blockquote>
      <figcaption className="mt-7 flex items-center gap-3.5">
        <span
          aria-hidden
          className="bg-walnut text-bg ring-sand ring-offset-surface inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold tracking-wide ring-2 ring-offset-2"
        >
          {review.initials}
        </span>
        <span className="min-w-0">
          <span className="text-ink block truncate font-semibold">{review.name}</span>
          <span className="text-small text-muted block truncate">
            {showProduct && review.product ? (
              <>
                <Link
                  href={review.product.href}
                  className="text-walnut hover:text-walnut-dark underline-offset-4 hover:underline"
                >
                  {review.product.title}
                </Link>
                <span aria-hidden className="mx-1.5">
                  ·
                </span>
              </>
            ) : null}
            {review.date}
          </span>
        </span>
      </figcaption>
    </figure>
  );
}
