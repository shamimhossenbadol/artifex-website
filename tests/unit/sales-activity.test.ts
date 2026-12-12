import { describe, expect, it } from "vitest";
import { bumpDue, DAILY_SALES_BUMP, homesLabel, pickRandom } from "@/lib/sales-activity";

describe("sales card count (ADR-134)", () => {
  it("is exact below 100, with one home in the singular", () => {
    expect(homesLabel(1)).toBe("1 home");
    expect(homesLabel(2)).toBe("2 homes");
    expect(homesLabel(30)).toBe("30 homes");
    expect(homesLabel(99)).toBe("99 homes");
  });

  it("rounds down to the ten with a plus from 100", () => {
    expect(homesLabel(100)).toBe("100+ homes");
    expect(homesLabel(127)).toBe("120+ homes");
    expect(homesLabel(1234)).toBe("1,230+ homes");
    expect(homesLabel(99_999)).toBe("99,990+ homes");
  });
});

describe("daily sales bump (ADR-132)", () => {
  it("bumps 5 products a day", () => {
    expect(DAILY_SALES_BUMP).toBe(5);
  });

  it("is due once per Dhaka day", () => {
    expect(bumpDue({ enabled: true, lastBumpedOn: null }, "2026-12-11")).toBe(true);
    expect(bumpDue({ enabled: true, lastBumpedOn: "2026-12-10" }, "2026-12-11")).toBe(true);
    expect(bumpDue({ enabled: true, lastBumpedOn: "2026-12-11" }, "2026-12-11")).toBe(false);
  });

  it("never runs while the admin has it switched off (ADR-137)", () => {
    expect(bumpDue({ enabled: false, lastBumpedOn: null }, "2026-12-11")).toBe(false);
    expect(bumpDue({ enabled: false, lastBumpedOn: "2026-12-10" }, "2026-12-11")).toBe(false);
  });

  it("picks n distinct items from the list", () => {
    const ids = Array.from({ length: 20 }, (_, i) => i + 1);
    for (let run = 0; run < 50; run++) {
      const picked = pickRandom(ids, 5);
      expect(picked).toHaveLength(5);
      expect(new Set(picked).size).toBe(5);
      for (const id of picked) expect(ids).toContain(id);
    }
  });

  it("takes everything when there are fewer items than n, and nothing from an empty list", () => {
    expect(pickRandom([3, 1, 2], 5).sort()).toEqual([1, 2, 3]);
    expect(pickRandom([], 5)).toEqual([]);
    expect(pickRandom([1, 2], 0)).toEqual([]);
  });

  it("uses the random source and leaves the input untouched", () => {
    const ids = [10, 20, 30, 40];
    expect(pickRandom(ids, 2, () => 0)).toEqual([10, 20]);
    expect(pickRandom(ids, 2, () => 0.999)).toEqual([40, 10]);
    expect(ids).toEqual([10, 20, 30, 40]);
  });

  it("gives every item a fair chance", () => {
    const hits = new Map<number, number>();
    for (let run = 0; run < 20_000; run++) {
      for (const id of pickRandom([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5)) {
        hits.set(id, (hits.get(id) ?? 0) + 1);
      }
    }
    for (const count of hits.values()) expect(count / 20_000).toBeGreaterThan(0.45);
    for (const count of hits.values()) expect(count / 20_000).toBeLessThan(0.55);
  });
});
