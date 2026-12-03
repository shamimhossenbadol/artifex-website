import type { RatingSummary as Summary } from "@/lib/reviews";
import { Stars } from "./Stars";

/** Average, count and a 5→1 star distribution (ADR-104). Bars are decorative; counts are text. */
export function RatingSummary({ summary }: { summary: Summary }) {
  const max = Math.max(1, ...summary.distribution);
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10">
      <div className="shrink-0">
        <p className="text-h1 tabular-nums">{summary.average.toFixed(1)}</p>
        <Stars rating={summary.average} className="mt-2" />
        <p className="text-small text-muted mt-2">
          {summary.count} {summary.count === 1 ? "review" : "reviews"}
        </p>
      </div>
      <dl className="flex w-full max-w-sm flex-col gap-1.5">
        {summary.distribution.map((count, i) => {
          const stars = 5 - i;
          return (
            <div key={stars} className="text-small flex items-center gap-3">
              <dt className="text-ink-soft w-12 shrink-0 tabular-nums">
                {stars} <span className="sr-only">{stars === 1 ? "star" : "stars"}</span>
                <span aria-hidden>★</span>
              </dt>
              <span aria-hidden className="bg-sand h-1.5 flex-1 overflow-hidden rounded-full">
                <span
                  className="bg-walnut block h-full rounded-full"
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </span>
              <dd className="text-muted w-8 shrink-0 text-right tabular-nums">{count}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
