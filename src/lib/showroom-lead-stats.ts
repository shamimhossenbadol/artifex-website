// Showroom insights (ADR-116): what the leads say about demand, lost sales and timing, built to
// answer three questions: how do we get more customers in, what do they expect from us, and what
// do we keep getting wrong. Pure, so it's unit tested without a database.
import {
  LEAD_INTERESTS,
  LEAD_STATUSES,
  LOST_REASONS,
  WAITING_FOR,
  WON_STATUSES,
  optionLabel,
  type LeadInterest,
  type LeadStatus,
} from "@/lib/showroom-leads";

/** What the stats read from each lead. */
export type LeadStatInput = {
  salesmanKey: string;
  salesman: string;
  status: LeadStatus;
  interests: LeadInterest[];
  waitingFor: string | null;
  lostReason: string | null;
  /** When it was logged: the visit time, near enough (the app logs as the customer leaves). */
  createdAt: Date;
  /** Sold only (ADR-154): optional sale amount in Taka. */
  soldPrice?: number | null;
  /** Sold only (ADR-154): optional advance paid in Taka. */
  advanceAmount?: number | null;
};

const soldSum = (facts: readonly LeadStatInput[], field: "soldPrice" | "advanceAmount") =>
  facts.reduce((sum, f) => sum + (f.status === "sold" ? (f[field] ?? 0) : 0), 0);

/** Lost reasons the showroom can act on (range, price, stock, service); the rest are the market. */
export const FIXABLE_REASONS: readonly string[] = [
  "price_high",
  "size",
  "design",
  "colour_fabric",
  "delivery",
  "quality",
  "custom",
];

export type CountRow = { value: string; label: string; count: number; share: number };

/** Saturday first: the Bangladeshi working week. */
export const WEEKDAYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"] as const;

export type SalesmanRow = {
  key: string;
  salesman: string;
  leads: number;
  won: number;
  /** Taka sold (ADR-154). */
  soldAmount: number;
  /** Taka received as advance (ADR-154). */
  advanceAmount: number;
  lost: number;
  /** Lost for a reason we could fix. */
  fixableLost: number;
  /** Follow-up: still to win. */
  open: number;
  conversion: number | null;
};

export type LeadStats = {
  leads: number;
  won: number;
  /** Taka sold (ADR-154). */
  soldAmount: number;
  /** Taka received as advance (ADR-154). */
  advanceAmount: number;
  lost: number;
  followUp: number;
  /** Won ÷ leads, whole percent. */
  conversion: number | null;
  /** Lost ÷ leads, whole percent. */
  lossRate: number | null;
  byStatus: CountRow[];
  /** Products customers bought (Sold) or came for (Lost), most asked first. */
  demand: CountRow[];
  lostReasons: (CountRow & { fixable: boolean })[];
  /** Lost sales we could have saved, and their share of all lost. */
  fixableLost: number;
  fixableShare: number | null;
  waitingFor: CountRow[];
  /**
   * Came for × why lost: rows are interests with lost sales, columns the lost reasons used, each
   * cell the lost leads with that interest and reason. Shows which product loses to what.
   */
  matrix: {
    rows: { value: string; label: string; lost: number; asked: number }[];
    columns: { value: string; label: string; fixable: boolean }[];
    cells: number[][];
  };
  /** Leads per weekday (Saturday first) and hour (0–23), Dhaka time. */
  heat: number[][];
  byWeekday: number[];
  byHour: number[];
  salesmen: SalesmanRow[];
};

export const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : null;

function countBy(list: readonly { value: string; label: string }[], values: string[]): CountRow[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const total = values.length;
  return [...counts]
    .map(([value, count]) => ({
      value,
      label: optionLabel(list, value),
      count,
      share: percent(count, total) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        list.findIndex((o) => o.value === a.value) - list.findIndex((o) => o.value === b.value),
    );
}

const DHAKA_OFFSET_MS = 6 * 3_600_000;
/** Weekday (0 = Saturday) and hour in Dhaka. */
export function dhakaSlot(at: Date): { weekday: number; hour: number } {
  const d = new Date(at.getTime() + DHAKA_OFFSET_MS);
  return { weekday: (d.getUTCDay() + 1) % 7, hour: d.getUTCHours() };
}

export function leadStats(facts: readonly LeadStatInput[]): LeadStats {
  const isWon = (s: LeadStatus) => WON_STATUSES.includes(s);
  const count = (s: LeadStatus) => facts.filter((f) => f.status === s).length;
  const won = facts.filter((f) => isWon(f.status)).length;
  const lostFacts = facts.filter((f) => f.status === "lost");
  const fixable = (r: string | null) => r !== null && FIXABLE_REASONS.includes(r);

  const lostReasons = countBy(
    LOST_REASONS,
    lostFacts.flatMap((f) => (f.lostReason ? [f.lostReason] : [])),
  ).map((r) => ({ ...r, fixable: fixable(r.value) }));
  const fixableLost = lostFacts.filter((f) => fixable(f.lostReason)).length;

  // Matrix: interests that lost sales × the reasons used.
  const asked = new Map<string, number>();
  for (const f of facts) for (const i of f.interests) asked.set(i, (asked.get(i) ?? 0) + 1);
  const rowsCount = countBy(
    LEAD_INTERESTS,
    lostFacts.flatMap((f) => f.interests),
  );
  const columns = lostReasons.map((r) => ({ value: r.value, label: r.label, fixable: r.fixable }));
  const cells = rowsCount.map((row) =>
    columns.map(
      (col) =>
        lostFacts.filter(
          (f) => f.lostReason === col.value && f.interests.includes(row.value as LeadInterest),
        ).length,
    ),
  );

  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const f of facts) {
    const { weekday, hour } = dhakaSlot(f.createdAt);
    heat[weekday]![hour]! += 1;
  }

  const salesmen = new Map<string, SalesmanRow>();
  for (const f of facts) {
    const row = salesmen.get(f.salesmanKey) ?? {
      key: f.salesmanKey,
      salesman: f.salesman,
      leads: 0,
      won: 0,
      soldAmount: 0,
      advanceAmount: 0,
      lost: 0,
      fixableLost: 0,
      open: 0,
      conversion: null,
    };
    row.leads += 1;
    if (isWon(f.status)) row.won += 1;
    if (f.status === "sold") {
      row.soldAmount += f.soldPrice ?? 0;
      row.advanceAmount += f.advanceAmount ?? 0;
    }
    if (f.status === "lost") row.lost += 1;
    if (f.status === "lost" && fixable(f.lostReason)) row.fixableLost += 1;
    if (f.status === "follow_up") row.open += 1;
    salesmen.set(f.salesmanKey, row);
  }

  return {
    leads: facts.length,
    won,
    soldAmount: soldSum(facts, "soldPrice"),
    advanceAmount: soldSum(facts, "advanceAmount"),
    lost: lostFacts.length,
    followUp: count("follow_up"),
    conversion: percent(won, facts.length),
    lossRate: percent(lostFacts.length, facts.length),
    byStatus: LEAD_STATUSES.map((s) => {
      const n = count(s.value);
      return { value: s.value, label: s.label, count: n, share: percent(n, facts.length) ?? 0 };
    }),
    demand: countBy(
      LEAD_INTERESTS,
      facts.flatMap((f) => f.interests),
    ),
    lostReasons,
    fixableLost,
    fixableShare: percent(fixableLost, lostFacts.length),
    waitingFor: countBy(
      WAITING_FOR,
      facts.flatMap((f) => (f.status === "follow_up" && f.waitingFor ? [f.waitingFor] : [])),
    ),
    matrix: {
      rows: rowsCount.map((r) => ({
        value: r.value,
        label: r.label,
        lost: r.count,
        asked: asked.get(r.value) ?? 0,
      })),
      columns,
      cells,
    },
    heat,
    byWeekday: heat.map((row) => row.reduce((n, v) => n + v, 0)),
    byHour: Array.from({ length: 24 }, (_, h) => heat.reduce((n, row) => n + row[h]!, 0)),
    salesmen: [...salesmen.values()]
      .map((s) => ({ ...s, conversion: percent(s.won, s.leads) }))
      .sort((a, b) => b.leads - a.leads || b.won - a.won || a.salesman.localeCompare(b.salesman)),
  };
}

/** "5 pm", "11 am". */
export function hourLabel(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${hour < 12 ? "am" : "pm"}`;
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
