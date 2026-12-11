import { describe, expect, it } from "vitest";
import { bumpDue, DAILY_SALES_BUMP, pickRandom } from "@/lib/sales-activity";

describe("daily sales bump (ADR-132)", () => {
  it("bumps 5 products a day", () => {
    expect(DAILY_SALES_BUMP).toBe(5);
  });

  it("is due once per Dhaka day", () => {
    expect(bumpDue(null, "2026-12-11")).toBe(true);
    expect(bumpDue("2026-12-10", "2026-12-11")).toBe(true);
    expect(bumpDue("2026-12-11", "2026-12-11")).toBe(false);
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
