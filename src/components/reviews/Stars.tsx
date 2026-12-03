import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** A read-only 1–5 star rating (ADR-104). Half stars aren't used: averages show as a number. */
export function Stars({
  rating,
  className,
  size = "size-4",
  tone = "walnut",
}: {
  rating: number;
  className?: string;
  size?: string;
  /** Gold on review cards (ADR-108); walnut elsewhere. */
  tone?: "walnut" | "gold";
}) {
  const filled = Math.round(rating);
  return (
    <span
      role="img"
      aria-label={`Rated ${rating} out of 5`}
      className={cn("inline-flex items-center gap-0.5", className)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          strokeWidth={1.5}
          className={cn(
            size,
            n <= filled
              ? tone === "gold"
                ? "fill-gold text-gold"
                : "fill-walnut text-walnut"
              : "text-line fill-transparent",
          )}
        />
      ))}
    </span>
  );
}
