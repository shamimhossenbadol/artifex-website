// Showroom visitor rows (ADR-105). One row per (Dhaka day, salesman key).
import { db } from "@/lib/db";
import { dateToDay, dayToDate, normalizeSalesman, type DayRange } from "@/lib/showroom";

export type ShowroomSource = "app" | "admin";

/**
 * Writes a day's counts in one transaction: upserts each salesman; with `replace`, salesmen not in
 * the list are removed so the list becomes the whole day. Logged leads (ADR-112) set a floor: a
 * salesman's count is never below the head count of their leads that day, and a salesman with
 * leads stays on the day (at that floor) even when a replace list leaves them out.
 */
export async function writeShowroomDay(
  day: string,
  entries: { salesman: string; visitors: number }[],
  replace: boolean,
  source: ShowroomSource,
): Promise<void> {
  const date = dayToDate(day);
  const rows = entries.map((e) => ({ ...normalizeSalesman(e.salesman), visitors: e.visitors }));
  await db.$transaction(async (tx) => {
    const leadRows = await tx.showroomLead.groupBy({
      by: ["salesmanKey"],
      where: { day: date },
      _sum: { visitors: true },
    });
    const floors = new Map(leadRows.map((r) => [r.salesmanKey, r._sum.visitors ?? 0]));
    if (replace) {
      const listed = new Set(rows.map((r) => r.key));
      await tx.showroomVisit.deleteMany({
        where: {
          day: date,
          salesmanKey: { notIn: [...listed, ...[...floors.keys()].filter((k) => !listed.has(k))] },
        },
      });
      // Salesmen left out of the list but with leads: back to their leads' head count.
      for (const [key, floor] of floors) {
        if (listed.has(key) || floor <= 0) continue;
        await tx.showroomVisit.updateMany({
          where: { day: date, salesmanKey: key },
          data: { visitors: floor, source },
        });
      }
    }
    for (const r of rows) {
      const visitors = Math.max(r.visitors, floors.get(r.key) ?? 0);
      await tx.showroomVisit.upsert({
        where: { day_salesmanKey: { day: date, salesmanKey: r.key } },
        create: { day: date, salesman: r.salesman, salesmanKey: r.key, visitors, source },
        update: { salesman: r.salesman, visitors, source },
      });
    }
  });
}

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
