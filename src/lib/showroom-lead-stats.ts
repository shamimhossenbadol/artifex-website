// Lead analytics for the showroom page (ADR-112): pure, so they're unit tested without a database.
import {
  FOLLOW_UP_STATUSES,
  LEAD_INTERESTS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LOST_REASONS,
  WON_STATUSES,
  optionLabel,
  type LeadDetails,
  type LeadInterest,
  type LeadStatus,
} from "@/lib/showroom-leads";

/** What the stats read from each lead (the repo's LeadFact has these and more). */
export type LeadStatInput = {
  salesmanKey: string;
  salesman: string;
  visitors: number;
  status: LeadStatus;
  amount: number | null;
  lostReason: string | null;
  source: string | null;
  interests: LeadInterest[];
  productName: string | null;
  productTitle: string | null;
  details: LeadDetails;
};

export type CountRow = { value: string; label: string; count: number };

export type LeadStats = {
  leads: number;
  /** Head count of all leads (people), the part of the visitor total that was logged as leads. */
  people: number;
  byStatus: CountRow[];
  /** Sold + Advance paid. */
  won: number;
  /** Hot + Follow-up still open. */
  open: number;
  lost: number;
  /** Won ÷ leads, whole percent (null without leads). */
  conversion: number | null;
  /** Sold amounts plus advance-order totals, ৳. */
  revenue: number;
  /** Advances taken on Advance-paid orders, ৳. */
  advances: number;
  lostReasons: CountRow[];
  interests: CountRow[];
  sources: CountRow[];
  /** What was sold (Sold / Advance paid), by product, most first. */
  products: { name: string; count: number; amount: number }[];
  salesmen: {
    key: string;
    salesman: string;
    leads: number;
    won: number;
    lost: number;
    revenue: number;
    conversion: number | null;
  }[];
};

const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : null;

function countBy(
  list: readonly { value: string; label: string }[],
  values: (string | null)[],
  keepEmpty = false,
): CountRow[] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  const rows = list.map((o) => ({ ...o, count: counts.get(o.value) ?? 0 }));
  // Values no longer in the list (renamed options) still count, under their stored value.
  for (const [value, count] of counts) {
    if (!list.some((o) => o.value === value))
      rows.push({ value, label: optionLabel(list, value), count });
  }
  return (keepEmpty ? rows : rows.filter((r) => r.count > 0)).sort((a, b) => b.count - a.count);
}

export function leadStats(facts: readonly LeadStatInput[]): LeadStats {
  const isWon = (s: LeadStatus) => WON_STATUSES.includes(s);
  const won = facts.filter((f) => isWon(f.status));
  const revenueOf = (f: LeadStatInput) => (isWon(f.status) ? (f.amount ?? 0) : 0);

  const products = new Map<string, { name: string; count: number; amount: number }>();
  for (const f of won) {
    const name = (f.productTitle ?? f.productName ?? "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const row = products.get(key) ?? { name, count: 0, amount: 0 };
    row.count += 1;
    row.amount += revenueOf(f);
    products.set(key, row);
  }

  const salesmen = new Map<string, LeadStats["salesmen"][number]>();
  for (const f of facts) {
    const row = salesmen.get(f.salesmanKey) ?? {
      key: f.salesmanKey,
      salesman: f.salesman,
      leads: 0,
      won: 0,
      lost: 0,
      revenue: 0,
      conversion: null,
    };
    row.leads += 1;
    if (isWon(f.status)) row.won += 1;
    if (f.status === "lost") row.lost += 1;
    row.revenue += revenueOf(f);
    salesmen.set(f.salesmanKey, row);
  }

  return {
    leads: facts.length,
    people: facts.reduce((n, f) => n + f.visitors, 0),
    byStatus: countBy(
      LEAD_STATUSES,
      facts.map((f) => f.status),
      true,
    ).sort(
      (a, b) =>
        LEAD_STATUSES.findIndex((s) => s.value === a.value) -
        LEAD_STATUSES.findIndex((s) => s.value === b.value),
    ),
    won: won.length,
    open: facts.filter((f) => FOLLOW_UP_STATUSES.includes(f.status)).length,
    lost: facts.filter((f) => f.status === "lost").length,
    conversion: percent(won.length, facts.length),
    revenue: facts.reduce((n, f) => n + revenueOf(f), 0),
    advances: facts.reduce(
      (n, f) => n + (f.status === "advance" ? (f.details.advance?.advance ?? 0) : 0),
      0,
    ),
    lostReasons: countBy(
      LOST_REASONS,
      facts.filter((f) => f.status === "lost").map((f) => f.lostReason),
    ),
    interests: countBy(
      LEAD_INTERESTS,
      facts.flatMap((f) => f.interests),
    ),
    sources: countBy(
      LEAD_SOURCES,
      facts.map((f) => f.source),
    ),
    products: [...products.values()]
      .sort((a, b) => b.count - a.count || b.amount - a.amount || a.name.localeCompare(b.name))
      .slice(0, 10),
    salesmen: [...salesmen.values()]
      .map((s) => ({ ...s, conversion: percent(s.won, s.leads) }))
      .sort((a, b) => b.won - a.won || b.leads - a.leads || a.salesman.localeCompare(b.salesman)),
  };
}

/** One CSV cell: quoted when needed, and formula-looking values defused (=, +, -, @). */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
