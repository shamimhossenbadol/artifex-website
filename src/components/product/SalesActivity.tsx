// Sales activity card (ADR-129, wording ADR-134): "Chosen by 30 homes and counting", under the
// inquiry buttons. An all-time count with no time window, since the daily bump (ADR-132) only adds.
// The count is entered per product by the admin and shown only when switched on. Flat, on sand,
// like the custom-quote card (ADR-063). Server component: no client JS.
import { House } from "lucide-react";
import { homesLabel } from "@/lib/sales-activity";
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
        <House strokeWidth={1.5} className="size-4" />
      </span>
      <span>
        <span className="font-semibold tabular-nums">Chosen by {homesLabel(units)}</span>{" "}
        <span className="text-ink-soft">and counting</span>
      </span>
    </p>
  );
}
