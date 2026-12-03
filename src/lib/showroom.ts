// Showroom visitors (ADR-105): one count per salesman per Dhaka day, sent by the Android app or
// entered in the admin. Pure helpers: input validation, salesman names, date windows and KPIs.
import { z } from "zod";
import { percentChange } from "@/lib/analytics";
import { toDhakaDateInput } from "@/lib/validation/home";

export const MAX_SHOWROOM_ENTRIES = 50;
export const MAX_DAILY_VISITORS = 10_000;
/** How far back the app may write (days). */
export const SHOWROOM_BACKFILL_DAYS = 400;
export const MAX_SHOWROOM_BODY_BYTES = 16_384;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" → that day at UTC midnight (how a DATE column round-trips). */
export function dayToDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/** A DATE column value → "YYYY-MM-DD". */
export function dateToDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today in Dhaka as "YYYY-MM-DD". */
export function dhakaToday(now: Date = new Date()): string {
  return toDhakaDateInput(now);
}

/** Adds whole days to a "YYYY-MM-DD" day. */
export function addDays(day: string, days: number): string {
  return dateToDay(new Date(dayToDate(day).getTime() + days * DAY_MS));
}

export function isRealDay(day: string): boolean {
  if (!DAY_PATTERN.test(day)) return false;
  const d = dayToDate(day);
  return !isNaN(d.getTime()) && dateToDay(d) === day;
}

/** Trimmed, single-spaced display name, and its case-insensitive match key. */
export function normalizeSalesman(name: string): { salesman: string; key: string } {
  const salesman = name.trim().replace(/\s+/g, " ");
  return { salesman, key: salesman.toLowerCase() };
}

const salesmanName = z
  .string({ error: "Add the salesman's name" })
  .transform((v) => normalizeSalesman(v).salesman)
  .pipe(z.string().min(1, "Add the salesman's name").max(60, "Keep names under 60 characters"));

export const showroomEntrySchema = z.object({
  salesman: salesmanName,
  visitors: z
    .number({ error: "visitors must be a whole number" })
    .int("visitors must be a whole number")
    .min(0, "visitors can't be negative")
    .max(MAX_DAILY_VISITORS, `visitors can't be above ${MAX_DAILY_VISITORS}`),
});

export type ShowroomEntry = z.infer<typeof showroomEntrySchema>;

/** A day the app may write: real, not in the future, within the backfill window. */
export function showroomDaySchema(now: Date = new Date()) {
  const today = dhakaToday(now);
  const earliest = addDays(today, -SHOWROOM_BACKFILL_DAYS);
  return z
    .string()
    .refine(isRealDay, "Use a date like 2026-12-03")
    .refine((d) => d <= today, "The date can't be in the future")
    .refine((d) => d >= earliest, `The date can't be more than ${SHOWROOM_BACKFILL_DAYS} days ago`);
}

/** Salesman counts; the admin may save an empty list to clear a day. */
const entriesSchema = (min: number) =>
  z
    .array(showroomEntrySchema)
    .min(min, "Send at least one salesman")
    .max(MAX_SHOWROOM_ENTRIES, `Up to ${MAX_SHOWROOM_ENTRIES} salesmen per day`)
    .superRefine((entries, ctx) => {
      const seen = new Set<string>();
      entries.forEach((e, i) => {
        const { key } = normalizeSalesman(e.salesman);
        if (seen.has(key)) {
          ctx.addIssue({
            code: "custom",
            message: `${e.salesman} is listed twice`,
            path: [i, "salesman"],
          });
        }
        seen.add(key);
      });
    });

/**
 * Body of POST /api/showroom/visits (ADR-105). The app sends counts only: the **server** decides the
 * day (today in Dhaka), so a wrong phone clock or a tampered request can't write to another day. A
 * body with a `date` is refused, so the app developer notices instead of it being ignored.
 */
export function showroomApiSchema(now: Date = new Date()) {
  return z
    .object({
      date: z
        .never({ error: "Don't send a date: the server records counts for today (Dhaka time)" })
        .optional(),
      mode: z.enum(["merge", "replace"]).default("merge"),
      entries: entriesSchema(1),
    })
    .transform(({ mode, entries }) => ({ date: dhakaToday(now), mode, entries }));
}

/** The admin "Edit day" form: any past day (corrections), replacing the day's list. */
export function showroomSaveSchema(now: Date = new Date()) {
  return z.object({
    date: showroomDaySchema(now),
    mode: z.enum(["merge", "replace"]).default("merge"),
    entries: entriesSchema(0),
  });
}

export type ShowroomSave = z.infer<ReturnType<typeof showroomSaveSchema>>;

/** "YYYY-MM" for the admin month picker; invalid → null. */
export function parseMonth(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

// ---------- Windows and KPIs -----------------------------------------------------------------

/** Inclusive day range. */
export type DayRange = { from: string; to: string };

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return dateToDay(new Date(Date.UTC(y, m, 0)));
}

/** First day of the month `delta` months from the month of `day`. */
export function shiftMonth(day: string, delta: number): string {
  const [y, m] = day.split("-").map(Number) as [number, number];
  return dateToDay(new Date(Date.UTC(y, m - 1 + delta, 1)));
}

export type ShowroomKpiKey =
  "today" | "yesterday" | "thisMonth" | "lastMonth" | "thisYear" | "lastYear";

/** The same month and day a year earlier; 29 Feb becomes 28 Feb. */
export function sameDayLastYear(day: string): string {
  const back = `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;
  return isRealDay(back) ? back : addDays(`${back.slice(0, 8)}01`, 27);
}

/**
 * Each card's range and the range it's compared with:
 * - today vs yesterday; yesterday vs the day before;
 * - this month to date vs the same number of days at the start of last month (clamped to its end);
 * - last month vs the month before.
 */
export function showroomWindows(
  today: string,
): Record<ShowroomKpiKey, { current: DayRange; previous: DayRange }> {
  const yesterday = addDays(today, -1);
  const thisStart = monthStart(today);
  const lastStart = shiftMonth(today, -1);
  const beforeStart = shiftMonth(today, -2);
  const lastEnd = monthEnd(lastStart.slice(0, 7));
  const elapsed = Number(today.slice(8, 10)) - 1;
  const sameStretch = addDays(lastStart, elapsed);
  const year = Number(today.slice(0, 4));
  return {
    today: { current: { from: today, to: today }, previous: { from: yesterday, to: yesterday } },
    yesterday: {
      current: { from: yesterday, to: yesterday },
      previous: { from: addDays(today, -2), to: addDays(today, -2) },
    },
    thisMonth: {
      current: { from: thisStart, to: today },
      previous: { from: lastStart, to: sameStretch < lastEnd ? sameStretch : lastEnd },
    },
    lastMonth: {
      current: { from: lastStart, to: lastEnd },
      previous: { from: beforeStart, to: monthEnd(beforeStart.slice(0, 7)) },
    },
    // ADR-106: 1 Jan to today vs the same stretch last year; all of last year vs the year before.
    thisYear: {
      current: { from: `${year}-01-01`, to: today },
      previous: { from: `${year - 1}-01-01`, to: sameDayLastYear(today) },
    },
    lastYear: {
      current: { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` },
      previous: { from: `${year - 2}-01-01`, to: `${year - 2}-12-31` },
    },
  };
}

export type ShowroomKpi = { value: number; previous: number; change: number | null };

export function showroomKpi(value: number, previous: number): ShowroomKpi {
  return { value, previous, change: percentChange(value, previous) };
}

/** Every day of a month with its total (0 when nothing was sent). */
export function fillMonth(
  month: string,
  totals: { day: string; visitors: number }[],
): { day: string; visitors: number }[] {
  const byDay = new Map(totals.map((t) => [t.day, t.visitors]));
  const end = monthEnd(month);
  const days: { day: string; visitors: number }[] = [];
  for (let d = `${month}-01`; d <= end; d = addDays(d, 1)) {
    days.push({ day: d, visitors: byDay.get(d) ?? 0 });
  }
  return days;
}
