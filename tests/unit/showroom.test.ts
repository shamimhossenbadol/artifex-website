// Showroom visitors (ADR-105, ADR-116): salesman names, date windows and KPIs.
import { describe, expect, it } from "vitest";
import {
  addDays,
  fillMonth,
  isRealDay,
  monthEnd,
  normalizeSalesman,
  showroomKpi,
  showroomWindows,
} from "@/lib/showroom";

describe("salesman names", () => {
  it("matches salesmen case-insensitively", () => {
    expect(normalizeSalesman("  KARIM  uddin ")).toEqual({
      salesman: "KARIM uddin",
      key: "karim uddin",
    });
  });
});

describe("showroom dates", () => {
  it("handles real days, month ends and leap years", () => {
    expect(isRealDay("2028-02-29")).toBe(true);
    expect(isRealDay("2026-02-29")).toBe(false);
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
    expect(monthEnd("2026-12")).toBe("2026-12-31");
  });

  it("compares each card with the right period", () => {
    const w = showroomWindows("2026-12-03");
    expect(w.today).toEqual({
      current: { from: "2026-12-03", to: "2026-12-03" },
      previous: { from: "2026-12-02", to: "2026-12-02" },
    });
    expect(w.yesterday.previous).toEqual({ from: "2026-12-01", to: "2026-12-01" });
    expect(w.thisMonth).toEqual({
      current: { from: "2026-12-01", to: "2026-12-03" },
      previous: { from: "2026-11-01", to: "2026-11-03" },
    });
    expect(w.lastMonth).toEqual({
      current: { from: "2026-11-01", to: "2026-11-30" },
      previous: { from: "2026-10-01", to: "2026-10-31" },
    });
  });

  it("year cards: year-to-date vs the same stretch last year, last year vs the one before", () => {
    const w = showroomWindows("2026-12-03");
    expect(w.thisYear).toEqual({
      current: { from: "2026-01-01", to: "2026-12-03" },
      previous: { from: "2025-01-01", to: "2025-12-03" },
    });
    expect(w.lastYear).toEqual({
      current: { from: "2025-01-01", to: "2025-12-31" },
      previous: { from: "2024-01-01", to: "2024-12-31" },
    });
    expect(showroomWindows("2028-02-29").thisYear.previous.to).toBe("2027-02-28");
  });

  it("clamps month-to-date to a shorter previous month, and crosses the year", () => {
    const march31 = showroomWindows("2026-03-31");
    expect(march31.thisMonth.previous).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    const jan2 = showroomWindows("2027-01-02");
    expect(jan2.thisMonth.previous).toEqual({ from: "2026-12-01", to: "2026-12-02" });
    expect(jan2.lastMonth.current).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(jan2.lastMonth.previous).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });

  it("works out % change and fills every day of a month", () => {
    expect(showroomKpi(30, 20)).toEqual({ value: 30, previous: 20, change: 50 });
    expect(showroomKpi(5, 0).change).toBeNull();
    const days = fillMonth("2026-02", [{ day: "2026-02-10", visitors: 7 }]);
    expect(days).toHaveLength(28);
    expect(days[9]).toEqual({ day: "2026-02-10", visitors: 7 });
    expect(days[0]?.visitors).toBe(0);
  });
});
