// Sales activity card (ADR-129): "30 units sold in the last 30 days", under the inquiry buttons.
// The count is entered per product by the admin and shown only when switched on. Flat, on sand,
// like the custom-quote card (ADR-063). Server component: no client JS.
import { TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function SalesActivity({ units, className }: { units: number; className?: string }) {
  return (
    <p
      className={cn(
        "border-line bg-sand text-small text-ink flex items-center gap-3 rounded-md border px-4 py-3",
        className,
      )}
    >
      <span
        aria-hidden
        className="bg-bg text-walnut inline-flex size-8 shrink-0 items-center justify-center rounded-full"
      >
        <TrendingUp strokeWidth={1.5} className="size-4" />
      </span>
      <span>
        <span className="font-semibold tabular-nums">
          {units.toLocaleString("en-US")} {units === 1 ? "unit" : "units"} sold
        </span>{" "}
        <span className="text-ink-soft">in the last 30 days</span>
      </span>
    </p>
  );
}
