// Showroom visitors (ADR-105): saving a day from the app or the admin, and the dashboard numbers.
import { connection } from "next/server";
import { percentChange } from "@/lib/analytics";
import {
  dhakaToday,
  normalizeSalesman,
  showroomKpi,
  showroomWindows,
  type ShowroomKpi,
  type ShowroomKpiKey,
  type ShowroomSave,
  type DayRange,
} from "@/lib/showroom";
import {
  effectiveGroup,
  groupDays,
  previousRange,
  rangeDays,
  resolveRange,
  type ShowroomBucket,
  type ShowroomExploreQuery,
  type ShowroomGroup,
  type ShowroomPreset,
} from "@/lib/showroom-explore";
import {
  findShowroomDay,
  showroomDailyTotals,
  showroomSalesmanNames,
  showroomSalesmanTotals,
  sumShowroomVisitors,
  writeShowroomDay,
  type ShowroomSource,
} from "@/server/repositories/showroom.repo";

export type ShowroomDay = {
  date: string;
  total: number;
  entries: { salesman: string; visitors: number }[];
};

export async function getShowroomDay(
  date: string,
): Promise<ShowroomDay & { updatedAt: Date | null }> {
  const rows = await findShowroomDay(date);
  return {
    date,
    total: rows.reduce((sum, r) => sum + r.visitors, 0),
    entries: rows.map(({ salesman, visitors }) => ({ salesman, visitors })),
    updatedAt: rows.reduce<Date | null>(
      (latest, r) => (!latest || r.updatedAt > latest ? r.updatedAt : latest),
      null,
    ),
  };
}

/** Merge (default) or replace the day's list, then return the day as stored. */
export async function saveShowroomDay(
  input: ShowroomSave,
  source: ShowroomSource,
): Promise<ShowroomDay> {
  await writeShowroomDay(input.date, input.entries, input.mode === "replace", source);
  const day = await getShowroomDay(input.date);
  return { date: day.date, total: day.total, entries: day.entries };
}

/** `date` is today in Dhaka; the four KPIs are keyed by period. */
export type ShowroomSummary = { date: string } & Record<ShowroomKpiKey, ShowroomKpi>;

export async function getShowroomSummary(now: Date = new Date()): Promise<ShowroomSummary> {
  await connection();
  const today = dhakaToday(now);
  const windows = showroomWindows(today);
  const keys = Object.keys(windows) as ShowroomKpiKey[];
  const values = await Promise.all(
    keys.map(async (k) => {
      const [value, previous] = await Promise.all([
        sumShowroomVisitors(windows[k].current),
        sumShowroomVisitors(windows[k].previous),
      ]);
      return [k, showroomKpi(value, previous)] as const;
    }),
  );
  return { date: today, ...(Object.fromEntries(values) as Record<ShowroomKpiKey, ShowroomKpi>) };
}

/** One bar of the explorer chart, with the matching bar of the previous period. */
export type ShowroomExploreBucket = ShowroomBucket & { previous: number | null };

export type ShowroomExplore = {
  range: DayRange & { preset: ShowroomPreset };
  previousRange: DayRange;
  group: ShowroomGroup;
  compare: boolean;
  /** The chosen salesman's display name, when the view is filtered. */
  salesman: string | null;
  salesmanOptions: string[];
  buckets: ShowroomExploreBucket[];
  total: ShowroomKpi;
  recordedDays: number;
  /** Average over days with any visitors. */
  perDay: number;
  best: ShowroomBucket | null;
  salesmen: {
    salesman: string;
    visitors: number;
    days: number;
    perDay: number;
    share: number;
    change: number | null;
  }[];
};

/**
 * The explorer (ADR-107): totals for any period, bucketed by day/week/month/year, optionally for
 * one salesman, with the previous period of the same length for comparison.
 */
export async function exploreShowroom(
  query: ShowroomExploreQuery,
  today: string,
): Promise<ShowroomExplore> {
  await connection();
  const range = resolveRange(query, today);
  const prev = previousRange(range);
  const group = effectiveGroup(query.group, rangeDays(range));
  const wanted = query.salesman ? normalizeSalesman(query.salesman).key : undefined;
  const span = { from: prev.from, to: range.to };

  const [names, salesmen, prevSalesmen] = await Promise.all([
    showroomSalesmanNames(span),
    showroomSalesmanTotals(range),
    showroomSalesmanTotals(prev),
  ]);
  // Only filter by a salesman who appears in the period (or the one before it).
  const salesmanKey = wanted && names.has(wanted) ? wanted : undefined;
  const [totals, prevTotals] = await Promise.all([
    showroomDailyTotals(range, salesmanKey),
    showroomDailyTotals(prev, salesmanKey),
  ]);

  const buckets = groupDays(range, group, totals);
  const prevBuckets = groupDays(prev, group, prevTotals);
  const sum = (rows: { visitors: number }[]) => rows.reduce((n, r) => n + r.visitors, 0);
  const total = sum(totals);
  const recorded = totals.filter((t) => t.visitors > 0).length;
  const prevByKey = new Map(prevSalesmen.map((p) => [p.key, p.visitors]));
  const allVisitors = sum(salesmen);

  return {
    range,
    previousRange: prev,
    group,
    compare: query.compare,
    salesman: salesmanKey ? (names.get(salesmanKey) ?? null) : null,
    salesmanOptions: [...names.values()].sort((a, b) => a.localeCompare(b)),
    buckets: buckets.map((b, i) => ({
      ...b,
      previous: query.compare ? (prevBuckets[i]?.visitors ?? 0) : null,
    })),
    total: showroomKpi(total, sum(prevTotals)),
    recordedDays: recorded,
    perDay: recorded > 0 ? Math.round(total / recorded) : 0,
    best: buckets.reduce<ShowroomBucket | null>(
      (b, x) => (x.visitors > 0 && (!b || x.visitors > b.visitors) ? x : b),
      null,
    ),
    salesmen: salesmen.map((s) => ({
      salesman: names.get(s.key) ?? s.key,
      visitors: s.visitors,
      days: s.days,
      perDay: s.days > 0 ? Math.round((s.visitors / s.days) * 10) / 10 : 0,
      share: allVisitors > 0 ? Math.round((s.visitors / allVisitors) * 100) : 0,
      change: percentChange(s.visitors, prevByKey.get(s.key) ?? 0),
    })),
  };
}
