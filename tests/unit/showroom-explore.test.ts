// Showroom explorer (ADR-107): query parsing, periods, grouping and labels.
import { describe, expect, it } from "vitest";
import {
  bucketLabel,
  bucketStart,
  effectiveGroup,
  exploreParams,
  groupDays,
  previousRange,
  rangeDays,
  resolveRange,
  showroomExploreSchema,
} from "@/lib/showroom-explore";

const TODAY = "2026-12-03"; // a Thursday

describe("explorer query", () => {
  it("defaults to this month and ignores junk", () => {
    expect(showroomExploreSchema.parse({})).toEqual({
      range: "this-month",
      from: undefined,
      to: undefined,
      group: undefined,
      compare: false,
      salesman: undefined,
      day: undefined,
    });
    const q = showroomExploreSchema.parse({
      range: "forever",
      group: "hour",
      compare: "1",
      salesman: "  ",
    });
    expect(q).toMatchObject({ range: "this-month", group: undefined, compare: true });
    expect(q.salesman).toBeUndefined();
  });

  it("builds short links and leaves defaults out", () => {
    expect(exploreParams({ range: "this-month" })).toBe("");
    expect(
      exploreParams({ range: "custom", from: "2026-01-01", to: "2026-03-31", compare: true }),
    ).toBe("?range=custom&from=2026-01-01&to=2026-03-31&compare=1");
    // Dates only travel with "custom".
    expect(exploreParams({ range: "12m", from: "2026-01-01", to: "2026-03-31" })).toBe(
      "?range=12m",
    );
  });
});

describe("periods", () => {
  const r = (range: string, extra: object = {}) =>
    resolveRange(showroomExploreSchema.parse({ range, ...extra }), TODAY);

  it("resolves every preset", () => {
    expect(r("7d")).toMatchObject({ from: "2026-11-27", to: TODAY });
    expect(r("30d")).toMatchObject({ from: "2026-11-04", to: TODAY });
    expect(r("this-month")).toMatchObject({ from: "2026-12-01", to: TODAY });
    expect(r("last-month")).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
    expect(r("6m")).toMatchObject({ from: "2026-07-01", to: TODAY });
    expect(r("12m")).toMatchObject({ from: "2026-01-01", to: TODAY });
    expect(r("this-year")).toMatchObject({ from: "2026-01-01", to: TODAY });
    expect(r("last-year")).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
  });

  it("custom dates: swapped ends, future clamped, too long trimmed, bad ones fall back", () => {
    expect(r("custom", { from: "2026-03-10", to: "2026-02-01" })).toMatchObject({
      preset: "custom",
      from: "2026-02-01",
      to: "2026-03-10",
    });
    expect(r("custom", { from: "2026-11-01", to: "2027-05-01" }).to).toBe(TODAY);
    const long = r("custom", { from: "2010-01-01", to: "2026-12-01" });
    expect(rangeDays(long)).toBe(1830);
    expect(r("custom", { from: "2026-02-30", to: "2026-03-01" }).preset).toBe("this-month");
  });

  it("previous period is the same length right before", () => {
    expect(previousRange({ from: "2026-12-01", to: "2026-12-03" })).toEqual({
      from: "2026-11-28",
      to: "2026-11-30",
    });
    expect(rangeDays({ from: "2025-01-01", to: "2025-12-31" })).toBe(365);
  });
});

describe("grouping", () => {
  it("picks a sensible group and coarsens one with too many bars", () => {
    expect(effectiveGroup(undefined, 31)).toBe("day");
    expect(effectiveGroup(undefined, 180)).toBe("week");
    expect(effectiveGroup(undefined, 365)).toBe("month");
    expect(effectiveGroup(undefined, 1830)).toBe("year");
    expect(effectiveGroup("day", 365)).toBe("day");
    expect(effectiveGroup("day", 900)).toBe("week");
    expect(effectiveGroup("month", 31)).toBe("month");
  });

  it("weeks run Saturday to Friday", () => {
    expect(bucketStart("2026-12-03", "week")).toBe("2026-11-28"); // Thu → Sat before
    expect(bucketStart("2026-11-28", "week")).toBe("2026-11-28"); // Sat
    expect(bucketStart("2026-12-04", "week")).toBe("2026-11-28"); // Fri
    expect(bucketStart("2026-12-03", "month")).toBe("2026-12-01");
    expect(bucketStart("2026-12-03", "year")).toBe("2026-01-01");
  });

  it("sums days into buckets clipped to the period, empty ones included", () => {
    const totals = [
      { day: "2026-11-27", visitors: 5 },
      { day: "2026-11-28", visitors: 7 },
      { day: "2026-12-03", visitors: 3 },
    ];
    expect(groupDays({ from: "2026-11-27", to: "2026-12-03" }, "week", totals)).toEqual([
      { from: "2026-11-27", to: "2026-11-27", visitors: 5 },
      { from: "2026-11-28", to: "2026-12-03", visitors: 10 },
    ]);
    const months = groupDays({ from: "2026-10-15", to: "2026-12-03" }, "month", totals);
    expect(months.map((m) => [m.from, m.to, m.visitors])).toEqual([
      ["2026-10-15", "2026-10-31", 0],
      ["2026-11-01", "2026-11-30", 12],
      ["2026-12-01", "2026-12-03", 3],
    ]);
    expect(groupDays({ from: TODAY, to: TODAY }, "day", [])).toEqual([
      { from: TODAY, to: TODAY, visitors: 0 },
    ]);
  });

  it("labels", () => {
    expect(bucketLabel({ from: "2026-11-28", to: "2026-12-04" }, "week")).toBe(
      "28 Nov – 4 Dec 2026",
    );
    expect(bucketLabel({ from: "2026-12-01", to: "2026-12-31" }, "month")).toBe("December 2026");
    expect(bucketLabel({ from: "2025-01-01", to: "2025-12-31" }, "year")).toBe("2025");
  });
});
