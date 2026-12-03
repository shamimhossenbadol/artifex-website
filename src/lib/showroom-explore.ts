// Showroom explorer (ADR-107): any period (presets or custom dates), grouped by day, week, month
// or year, optionally for one salesman and against the previous period of the same length.
// Pure helpers: query parsing, range maths and bucketing.
import { z } from "zod";
import {
  addDays,
  dayToDate,
  isRealDay,
  monthEnd,
  monthStart,
  shiftMonth,
  type DayRange,
} from "@/lib/showroom";

export const SHOWROOM_PRESETS = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "6m", label: "Last 6 months" },
  { value: "12m", label: "Last 12 months" },
  { value: "this-year", label: "This year" },
  { value: "last-year", label: "Last year" },
  { value: "custom", label: "Custom dates" },
] as const;
export type ShowroomPreset = (typeof SHOWROOM_PRESETS)[number]["value"];

export const SHOWROOM_GROUPS = [
  { value: "day", label: "By day" },
  { value: "week", label: "By week" },
  { value: "month", label: "By month" },
  { value: "year", label: "By year" },
] as const;
export type ShowroomGroup = (typeof SHOWROOM_GROUPS)[number]["value"];

/** Longest period the explorer reads (about five years). */
export const MAX_EXPLORE_DAYS = 1830;
/** Most bars in one chart; a finer grouping than this is coarsened. */
export const MAX_BUCKETS = 400;

const DAY_MS = 86_400_000;
const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const presetValues = SHOWROOM_PRESETS.map((p) => p.value) as [ShowroomPreset, ...ShowroomPreset[]];
const groupValues = SHOWROOM_GROUPS.map((g) => g.value) as [ShowroomGroup, ...ShowroomGroup[]];

/** /admin/showroom search params; anything odd falls back to a default instead of failing. */
export const showroomExploreSchema = z.object({
  range: z.preprocess(first, z.enum(presetValues).catch("this-month").default("this-month")),
  from: z.preprocess(first, z.string().max(10).optional().catch(undefined)),
  to: z.preprocess(first, z.string().max(10).optional().catch(undefined)),
  group: z.preprocess(first, z.enum(groupValues).optional().catch(undefined)),
  compare: z.preprocess(
    first,
    z
      .string()
      .optional()
      .catch(undefined)
      .transform((v) => v === "1"),
  ),
  salesman: z.preprocess(
    first,
    z
      .string()
      .trim()
      .max(60)
      .optional()
      .catch(undefined)
      .transform((v) => (v ? v : undefined)),
  ),
  day: z.preprocess(first, z.string().max(10).optional().catch(undefined)),
});
export type ShowroomExploreQuery = z.infer<typeof showroomExploreSchema>;

/** Days in a range, both ends included. */
export function rangeDays(r: DayRange): number {
  return Math.round((dayToDate(r.to).getTime() - dayToDate(r.from).getTime()) / DAY_MS) + 1;
}

/** The period a query asks for, never past today and never longer than MAX_EXPLORE_DAYS. */
export function resolveRange(
  q: Pick<ShowroomExploreQuery, "range" | "from" | "to">,
  today: string,
): DayRange & { preset: ShowroomPreset } {
  const year = Number(today.slice(0, 4));
  switch (q.range) {
    case "7d":
      return { preset: "7d", from: addDays(today, -6), to: today };
    case "30d":
      return { preset: "30d", from: addDays(today, -29), to: today };
    case "90d":
      return { preset: "90d", from: addDays(today, -89), to: today };
    case "last-month": {
      const from = shiftMonth(today, -1);
      return { preset: "last-month", from, to: monthEnd(from.slice(0, 7)) };
    }
    case "6m":
      return { preset: "6m", from: shiftMonth(today, -5), to: today };
    case "12m":
      return { preset: "12m", from: shiftMonth(today, -11), to: today };
    case "this-year":
      return { preset: "this-year", from: `${year}-01-01`, to: today };
    case "last-year":
      return { preset: "last-year", from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    case "custom": {
      const from = q.from && isRealDay(q.from) ? q.from : null;
      const rawTo = q.to && isRealDay(q.to) ? q.to : null;
      if (from && rawTo) {
        const to = rawTo > today ? today : rawTo;
        const [a, b] = from <= to ? [from, to] : [to, from];
        const start =
          rangeDays({ from: a, to: b }) > MAX_EXPLORE_DAYS
            ? addDays(b, -(MAX_EXPLORE_DAYS - 1))
            : a;
        if (start <= today) return { preset: "custom", from: start, to: b };
      }
      return { preset: "this-month", from: monthStart(today), to: today };
    }
    default:
      return { preset: "this-month", from: monthStart(today), to: today };
  }
}

/** The same number of days straight before the range. */
export function previousRange(r: DayRange): DayRange {
  const n = rangeDays(r);
  return { from: addDays(r.from, -n), to: addDays(r.from, -1) };
}

/** A sensible grouping for the length of the period. */
export function autoGroup(days: number): ShowroomGroup {
  if (days <= 62) return "day";
  if (days <= 190) return "week";
  if (days <= 1100) return "month";
  return "year";
}

const GROUP_ORDER: ShowroomGroup[] = ["day", "week", "month", "year"];
const APPROX_DAYS: Record<ShowroomGroup, number> = { day: 1, week: 7, month: 30, year: 365 };

/** The requested grouping (or the automatic one), coarsened until it fits MAX_BUCKETS bars. */
export function effectiveGroup(requested: ShowroomGroup | undefined, days: number): ShowroomGroup {
  let i = GROUP_ORDER.indexOf(requested ?? autoGroup(days));
  while (i < GROUP_ORDER.length - 1 && days / APPROX_DAYS[GROUP_ORDER[i]!] > MAX_BUCKETS) i++;
  return GROUP_ORDER[i]!;
}

/** Start of the bucket a day falls in. Weeks run Saturday to Friday (the Dhaka work week). */
export function bucketStart(day: string, group: ShowroomGroup): string {
  switch (group) {
    case "day":
      return day;
    case "week": {
      const dow = dayToDate(day).getUTCDay(); // 0 Sun … 6 Sat
      return addDays(day, -((dow + 1) % 7));
    }
    case "month":
      return `${day.slice(0, 7)}-01`;
    case "year":
      return `${day.slice(0, 4)}-01-01`;
  }
}

function bucketEnd(start: string, group: ShowroomGroup): string {
  switch (group) {
    case "day":
      return start;
    case "week":
      return addDays(start, 6);
    case "month":
      return monthEnd(start.slice(0, 7));
    case "year":
      return `${start.slice(0, 4)}-12-31`;
  }
}

export type ShowroomBucket = { from: string; to: string; visitors: number };

/** Daily totals summed into buckets covering the whole range (empty buckets count 0). */
export function groupDays(
  range: DayRange,
  group: ShowroomGroup,
  totals: { day: string; visitors: number }[],
): ShowroomBucket[] {
  const byDay = new Map(totals.map((t) => [t.day, t.visitors]));
  const buckets: ShowroomBucket[] = [];
  let cursor = range.from;
  while (cursor <= range.to) {
    const end = bucketEnd(bucketStart(cursor, group), group);
    const to = end < range.to ? end : range.to;
    let visitors = 0;
    for (let d = cursor; d <= to; d = addDays(d, 1)) visitors += byDay.get(d) ?? 0;
    buckets.push({ from: cursor, to, visitors });
    cursor = addDays(to, 1);
  }
  return buckets;
}

const fmt = (day: string, opts: Intl.DateTimeFormatOptions) =>
  dayToDate(day).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

/** Full label: "3 Dec 2026", "29 Nov – 5 Dec 2026", "December 2026", "2026". */
export function bucketLabel(b: Pick<ShowroomBucket, "from" | "to">, group: ShowroomGroup): string {
  switch (group) {
    case "day":
      return fmt(b.from, { day: "numeric", month: "short", year: "numeric" });
    case "week":
      return b.from === b.to
        ? fmt(b.from, { day: "numeric", month: "short", year: "numeric" })
        : `${fmt(b.from, { day: "numeric", month: "short" })} – ${fmt(b.to, { day: "numeric", month: "short", year: "numeric" })}`;
    case "month":
      return fmt(b.from, { month: "long", year: "numeric" });
    case "year":
      return b.from.slice(0, 4);
  }
}

/** Short axis label: "3", "29 Nov", "Dec", "2026" (the first bar, a new month or year adds it). */
export function bucketTick(
  b: Pick<ShowroomBucket, "from">,
  group: ShowroomGroup,
  index: number,
): string {
  switch (group) {
    case "day":
      return index === 0 || b.from.endsWith("-01")
        ? fmt(b.from, { day: "numeric", month: "short" })
        : String(Number(b.from.slice(8, 10)));
    case "week":
      return fmt(b.from, { day: "numeric", month: "short" });
    case "month":
      return index === 0 || b.from.slice(5, 7) === "01"
        ? fmt(b.from, { month: "short", year: "2-digit" })
        : fmt(b.from, { month: "short" });
    case "year":
      return b.from.slice(0, 4);
  }
}

/** "1 Nov – 3 Dec 2026" for the whole period. */
export function rangeLabel(r: DayRange): string {
  if (r.from === r.to) return fmt(r.from, { day: "numeric", month: "short", year: "numeric" });
  const sameYear = r.from.slice(0, 4) === r.to.slice(0, 4);
  return `${fmt(r.from, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" })} – ${fmt(r.to, { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Search params for a view, leaving defaults out so links stay short. */
export function exploreParams(v: {
  range: ShowroomPreset;
  from?: string;
  to?: string;
  group?: ShowroomGroup;
  compare?: boolean;
  salesman?: string;
  day?: string;
}): string {
  const p = new URLSearchParams();
  if (v.range !== "this-month") p.set("range", v.range);
  if (v.range === "custom" && v.from && v.to) {
    p.set("from", v.from);
    p.set("to", v.to);
  }
  if (v.group) p.set("group", v.group);
  if (v.compare) p.set("compare", "1");
  if (v.salesman) p.set("salesman", v.salesman);
  if (v.day) p.set("day", v.day);
  const qs = p.toString();
  return qs ? `?${qs}` : "";
}
