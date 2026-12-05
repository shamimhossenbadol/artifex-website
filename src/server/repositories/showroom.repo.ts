// Showroom visitor rows (ADR-105). One row per (Dhaka day, salesman key), kept by the leads
// (ADR-116: showroom-lead.repo adds and removes one per customer).
import { db } from "@/lib/db";
import { dateToDay, dayToDate, type DayRange } from "@/lib/showroom";

export type ShowroomSource = "app" | "admin";

/** A day's salesmen, most visitors first. */
export async function findShowroomDay(
  day: string,
): Promise<{ salesman: string; visitors: number; source: string; updatedAt: Date }[]> {
  return db.showroomVisit.findMany({
    where: { day: dayToDate(day) },
    orderBy: [{ visitors: "desc" }, { salesman: "asc" }],
    select: { salesman: true, visitors: true, source: true, updatedAt: true },
  });
}

/** A day range, optionally for one salesman (by match key, ADR-107). */
const rangeWhere = (r: DayRange, salesmanKey?: string) => ({
  day: { gte: dayToDate(r.from), lte: dayToDate(r.to) },
  ...(salesmanKey ? { salesmanKey } : {}),
});

export async function sumShowroomVisitors(range: DayRange): Promise<number> {
  const row = await db.showroomVisit.aggregate({
    where: rangeWhere(range),
    _sum: { visitors: true },
  });
  return row._sum.visitors ?? 0;
}

/** Daily totals in a range (days with rows only). */
export async function showroomDailyTotals(
  range: DayRange,
  salesmanKey?: string,
): Promise<{ day: string; visitors: number }[]> {
  const rows = await db.showroomVisit.groupBy({
    by: ["day"],
    where: rangeWhere(range, salesmanKey),
    _sum: { visitors: true },
    orderBy: { day: "asc" },
  });
  return rows.map((r) => ({ day: dateToDay(r.day), visitors: r._sum.visitors ?? 0 }));
}

/** Per-salesman totals and days worked in a range, best first. */
export async function showroomSalesmanTotals(
  range: DayRange,
): Promise<{ key: string; visitors: number; days: number }[]> {
  const rows = await db.showroomVisit.groupBy({
    by: ["salesmanKey"],
    where: rangeWhere(range),
    _sum: { visitors: true },
    _count: { _all: true },
  });
  return rows
    .map((r) => ({ key: r.salesmanKey, visitors: r._sum.visitors ?? 0, days: r._count._all }))
    .sort((a, b) => b.visitors - a.visitors || a.key.localeCompare(b.key));
}

/** The latest display name for each salesman key in a range. */
export async function showroomSalesmanNames(range: DayRange): Promise<Map<string, string>> {
  const rows = await db.showroomVisit.findMany({
    where: rangeWhere(range),
    orderBy: { day: "desc" },
    select: { salesmanKey: true, salesman: true },
  });
  const names = new Map<string, string>();
  for (const r of rows) if (!names.has(r.salesmanKey)) names.set(r.salesmanKey, r.salesman);
  return names;
}
