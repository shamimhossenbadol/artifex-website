// Shared look of showroom leads in the admin (ADR-112): status colours and small helpers.
import { formatBDT } from "@/lib/format";
import type { LeadStatus } from "@/lib/showroom-leads";

/** Status pill colours (design tokens only). */
export const LEAD_STATUS_TONE: Record<LeadStatus, string> = {
  sold: "bg-success text-white",
  advance: "bg-success/12 text-success",
  hot: "bg-sale/12 text-sale",
  follow_up: "bg-gold/18 text-gold-dark",
  browsing: "bg-sand text-ink-soft",
  lost: "bg-danger/10 text-danger",
};

/** Bar colours for the status breakdown. */
export const LEAD_STATUS_BAR: Record<LeadStatus, string> = {
  sold: "bg-success",
  advance: "bg-success/60",
  hot: "bg-sale",
  follow_up: "bg-gold",
  browsing: "bg-line",
  lost: "bg-danger",
};

/** ৳ 1,25,000: the site's own Taka format (lakh grouping). */
export const formatTaka = formatBDT;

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

/** "01711111111" → "+8801711111111" for wa.me / tel: links. */
export const intlPhone = (phone: string) => `+88${phone}`;
