import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ReviewVM } from "@/server/services/review.service";
import { Stars } from "./Stars";

/**
 * One review (ADR-104): stars, the words in the serif face as a quote, then the reviewer with an
 * initials circle, the product (linked while it's live) and the date. Plain text only: messages
 * are rendered escaped, line breaks kept.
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
        "border-line bg-surface flex h-full flex-col rounded-md border p-6 md:p-7",
        className,
      )}
    >
      <Stars rating={review.rating} />
      <blockquote className="mt-4 flex-1">
        <p
          className={cn(
            "text-h3 text-ink font-medium whitespace-pre-line",
            clamp && "line-clamp-6",
          )}
        >
          “{review.message}”
        </p>
      </blockquote>
      <figcaption className="border-line mt-6 flex items-center gap-3 border-t pt-5">
        <span
          aria-hidden
          className="bg-sand text-walnut inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
        >
          {review.initials}
        </span>
        <span className="min-w-0">
          <span className="text-ink block truncate font-medium">{review.name}</span>
          <span className="text-small text-muted block truncate">
            {showProduct && review.product ? (
              <>
                <Link
                  href={review.product.href}
                  className="hover:text-ink underline-offset-4 hover:underline"
                >
                  {review.product.title}
                </Link>
                {" · "}
              </>
            ) : null}
            {review.date}
          </span>
        </span>
      </figcaption>
    </figure>
  );
}
