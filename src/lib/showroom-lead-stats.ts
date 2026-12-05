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
};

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
  lost: number;
  /** Lost for a reason we could fix. */
  fixableLost: number;
  /** Hot + Follow-up: still to win. */
  open: number;
  conversion: number | null;
};

export type LeadStats = {
  leads: number;
  won: number;
  lost: number;
  hot: number;
  followUp: number;
  browsing: number;
  /** Won ÷ leads, whole percent. */
  conversion: number | null;
  /** Lost ÷ leads, whole percent. */
  lossRate: number | null;
  byStatus: CountRow[];
  /** What customers came for (Hot, Just browsing and Lost leads), most asked first. */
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
      lost: 0,
      fixableLost: 0,
      open: 0,
      conversion: null,
    };
    row.leads += 1;
    if (isWon(f.status)) row.won += 1;
    if (f.status === "lost") row.lost += 1;
    if (f.status === "lost" && fixable(f.lostReason)) row.fixableLost += 1;
    if (f.status === "hot" || f.status === "follow_up") row.open += 1;
    salesmen.set(f.salesmanKey, row);
  }

  return {
    leads: facts.length,
    won,
    lost: lostFacts.length,
    hot: count("hot"),
    followUp: count("follow_up"),
    browsing: count("browsing"),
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

export type Insight = { tone: "good" | "bad" | "info"; title: string; text: string };

/** The fewest leads before a pattern is worth a sentence. */
const MIN_LEADS = 5;

/**
 * Plain-language findings, most useful first: what's losing sales, what customers want, when they
 * come, who converts, and who to call back. Each needs enough data to mean something.
 */
export function leadInsights(now: LeadStats, before: LeadStats): Insight[] {
  const out: Insight[] = [];
  if (now.leads < MIN_LEADS) return out;

  // 1. Conversion against the previous period.
  if (now.conversion !== null) {
    const diff = before.conversion === null ? null : now.conversion - before.conversion;
    out.push({
      tone: diff === null || diff === 0 ? "info" : diff > 0 ? "good" : "bad",
      title: `${now.conversion}% of customers bought`,
      text:
        diff === null || diff === 0
          ? `${now.won} of ${now.leads} customers bought or paid an advance.`
          : `${now.won} of ${now.leads} customers bought or paid an advance, ${Math.abs(diff)} ${Math.abs(diff) === 1 ? "point" : "points"} ${diff > 0 ? "up on" : "down from"} the previous period.`,
    });
  }

  // 2. The biggest fixable reason for lost sales.
  const topFixable = now.lostReasons.find((r) => r.fixable);
  if (topFixable && topFixable.count >= 2) {
    out.push({
      tone: "bad",
      title: `Fix first: ${topFixable.label.toLowerCase()}`,
      text: `${topFixable.count} of ${now.lost} lost sales (${topFixable.share}%) were lost to this.${
        now.fixableShare !== null
          ? ` In all, ${now.fixableShare}% of lost sales were for reasons we can fix.`
          : ""
      }`,
    });
  }

  // 3. The product that loses most to one reason.
  let hot: { row: string; col: string; n: number } | null = null;
  now.matrix.cells.forEach((cells, r) =>
    cells.forEach((n, c) => {
      if (n >= 2 && (!hot || n > hot.n)) {
        hot = { row: now.matrix.rows[r]!.label, col: now.matrix.columns[c]!.label, n };
      }
    }),
  );
  const spot = hot as { row: string; col: string; n: number } | null;
  if (spot) {
    out.push({
      tone: "bad",
      title: `${spot.row}: ${spot.col.toLowerCase()}`,
      text: `${spot.n} customers who came for ${spot.row.toLowerCase()} left because of ${spot.col.toLowerCase()}. Check the range, price and stock there.`,
    });
  }

  // 4. What customers come for.
  const want = now.demand[0];
  if (want && want.count >= 3) {
    const second = now.demand[1];
    out.push({
      tone: "info",
      title: `Most wanted: ${want.label}`,
      text: `${want.share}% of answers${second ? `, then ${second.label.toLowerCase()} (${second.share}%)` : ""}. Lead the showroom floor and the ads with it.`,
    });
  }

  // 5. What follow-ups wait for.
  const wait = now.waitingFor[0];
  if (wait && wait.count >= 2) {
    out.push({
      tone: "info",
      title: `Follow-ups wait for: ${wait.label.toLowerCase()}`,
      text: `${wait.count} of ${now.followUp} customers who need time are waiting for this.${
        wait.value === "measurement"
          ? " Offer a home measurement visit on the spot."
          : wait.value === "budget"
            ? " An instalment or advance-booking offer could close them."
            : wait.value === "family"
              ? " Invite them back with the family, or send photos on WhatsApp."
              : ""
      }`,
    });
  }

  // 6. When customers come.
  if (now.leads >= 20) {
    const busyDay = now.byWeekday.indexOf(Math.max(...now.byWeekday));
    const quietDay = now.byWeekday.indexOf(Math.min(...now.byWeekday));
    const busyHour = now.byHour.indexOf(Math.max(...now.byHour));
    out.push({
      tone: "info",
      title: `Busiest: ${WEEKDAYS[busyDay]}, around ${hourLabel(busyHour)}`,
      text: `Quietest day: ${WEEKDAYS[quietDay]}. Put the best salesmen on the busy hours, and run ads before the quiet day.`,
    });
  }

  // 7. Who converts best (salesmen with enough customers).
  const ranked = now.salesmen.filter((s) => s.leads >= MIN_LEADS && s.conversion !== null);
  if (ranked.length >= 2) {
    const sorted = [...ranked].sort((a, b) => b.conversion! - a.conversion!);
    const best = sorted[0]!;
    const worst = sorted[sorted.length - 1]!;
    if (best.conversion! - worst.conversion! >= 10) {
      out.push({
        tone: "info",
        title: `${best.salesman} converts best`,
        text: `${best.conversion}% of ${best.salesman}'s customers bought, against ${worst.conversion}% for ${worst.salesman}.`,
      });
    }
  }

  // 8. Customers still to win.
  const open = now.hot + now.followUp;
  if (open > 0) {
    out.push({
      tone: "good",
      title: `${open} customers still to win`,
      text: `${now.hot} hot and ${now.followUp} on follow-up. Call them back before they buy elsewhere.`,
    });
  }
  return out;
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
