// Showroom visitors (ADR-105): saving a day from the app or the admin, and the dashboard numbers.
import { connection } from "next/server";
import {
  dhakaToday,
  fillMonth,
  monthEnd,
  showroomKpi,
  showroomWindows,
  type ShowroomKpi,
  type ShowroomKpiKey,
  type ShowroomSave,
} from "@/lib/showroom";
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

export type ShowroomMonth = {
  month: string;
  days: { day: string; visitors: number }[];
  total: number;
  /** Average per day that has any visitors recorded. */
  average: number;
  best: { day: string; visitors: number } | null;
  salesmen: { salesman: string; visitors: number; days: number; perDay: number }[];
};

export async function getShowroomMonth(month: string): Promise<ShowroomMonth> {
  await connection();
  const range = { from: `${month}-01`, to: monthEnd(month) };
  const [totals, salesmen, names] = await Promise.all([
    showroomDailyTotals(range),
    showroomSalesmanTotals(range),
    showroomSalesmanNames(range),
  ]);
  const days = fillMonth(month, totals);
  const total = totals.reduce((sum, t) => sum + t.visitors, 0);
  const recorded = totals.filter((t) => t.visitors > 0);
  const best = recorded.reduce<{ day: string; visitors: number } | null>(
    (b, t) => (!b || t.visitors > b.visitors ? t : b),
    null,
  );
  return {
    month,
    days,
    total,
    average: recorded.length > 0 ? Math.round(total / recorded.length) : 0,
    best,
    salesmen: salesmen.map((s) => ({
      salesman: names.get(s.key) ?? s.key,
      visitors: s.visitors,
      days: s.days,
      perDay: s.days > 0 ? Math.round((s.visitors / s.days) * 10) / 10 : 0,
    })),
  };
}
