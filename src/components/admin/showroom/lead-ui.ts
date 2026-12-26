// Shared look of showroom leads in the admin (ADR-112, ADR-116): status colours and small helpers.
import type { LeadStatus } from "@/lib/showroom-leads";

/** Status pill colours (design tokens only). */
export const LEAD_STATUS_TONE: Record<LeadStatus, string> = {
  sold: "bg-success text-white",
  follow_up: "bg-gold/18 text-gold-dark",
  lost: "bg-danger/10 text-danger",
};

/** Bar colours for the status breakdown. */
export const LEAD_STATUS_BAR: Record<LeadStatus, string> = {
  sold: "bg-success",
  follow_up: "bg-gold",
  lost: "bg-danger",
};

/** "5 Dec" (or "5 Dec 2025" outside the current year) from "YYYY-MM-DD". */
export function shortDay(day: string, today: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}
