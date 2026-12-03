// Showroom visitors (ADR-105): input rules, date windows, KPIs and the API route.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  fillMonth,
  isRealDay,
  monthEnd,
  normalizeSalesman,
  showroomKpi,
  showroomApiSchema,
  showroomSaveSchema,
  showroomWindows,
} from "@/lib/showroom";

// 10:00 on 3 Dec 2026 in Dhaka.
const NOW = new Date("2026-12-03T04:00:00Z");

describe("showroom input", () => {
  const api = showroomApiSchema(NOW);
  const issues = (
    schema: {
      safeParse: (v: unknown) => {
        success: boolean;
        error?: { issues: { path: PropertyKey[] }[] };
      };
    },
    body: unknown,
  ) => {
    const r = schema.safeParse(body);
    return r.success ? [] : (r.error?.issues ?? []).map((i) => i.path.join("."));
  };

  it("API: the server sets the day (today in Dhaka); the app sends counts only", () => {
    const r = api.safeParse({ entries: [{ salesman: "  Karim   Uddin ", visitors: 12 }] });
    expect(r.success && r.data).toEqual({
      date: "2026-12-03",
      mode: "merge",
      entries: [{ salesman: "Karim Uddin", visitors: 12 }],
    });
    // 21:00 UTC on 2 Dec is already 3 Dec in Dhaka.
    const late = showroomApiSchema(new Date("2026-12-02T21:00:00Z")).safeParse({
      entries: [{ salesman: "A", visitors: 1 }],
    });
    expect(late.success && late.data.date).toBe("2026-12-03");
    // A date from the app is refused, not silently used or ignored.
    expect(issues(api, { date: "2026-11-01", entries: [{ salesman: "A", visitors: 1 }] })).toEqual([
      "date",
    ]);
  });

  it("API: rejects bad counts, empty lists and duplicate salesmen", () => {
    expect(issues(api, { entries: [] })).toEqual(["entries"]);
    expect(
      issues(api, {
        entries: [
          { salesman: "", visitors: 1 },
          { salesman: "B", visitors: -1 },
          { salesman: "C", visitors: 1.5 },
          { salesman: "D", visitors: 10_001 },
        ],
      }),
    ).toEqual([
      "entries.0.salesman",
      "entries.1.visitors",
      "entries.2.visitors",
      "entries.3.visitors",
    ]);
    expect(
      issues(api, {
        entries: [
          { salesman: "Karim", visitors: 1 },
          { salesman: " karim ", visitors: 2 },
        ],
      }),
    ).toEqual(["entries.1.salesman"]);
    expect(issues(api, { mode: "wipe", entries: [{ salesman: "A", visitors: 1 }] })).toEqual([
      "mode",
    ]);
  });

  it("admin: any real past day within the window; an empty list clears the day", () => {
    const admin = showroomSaveSchema(NOW);
    const ok = admin.safeParse({ date: "2026-11-20", mode: "replace", entries: [] });
    expect(ok.success).toBe(true);
    for (const date of ["2026-12-04", "2026-02-30", "2024-01-01"]) {
      expect(issues(admin, { date, entries: [] }), date).toEqual(["date"]);
    }
  });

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

// ---------- API route -------------------------------------------------------------------------

const service = vi.hoisted(() => ({
  saveShowroomDay: vi.fn(),
  getShowroomDay: vi.fn(),
  getShowroomSummary: vi.fn(),
}));
const env = vi.hoisted(() => ({ key: "k".repeat(40) as string | undefined }));
vi.mock("@/server/services/showroom.service", () => service);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ SHOWROOM_API_KEY: env.key }) }));

const { POST, GET } = await import("@/app/api/showroom/visits/route");
const { NextRequest } = await import("next/server");

const KEY = "k".repeat(40);
const post = (body: unknown, auth: string | null = `Bearer ${KEY}`) =>
  POST(
    new NextRequest("https://example.com/api/showroom/visits", {
      method: "POST",
      headers: auth ? { authorization: auth, "content-type": "application/json" } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/showroom/visits", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    env.key = KEY;
    service.saveShowroomDay.mockResolvedValue({
      date: "2026-12-03",
      total: 19,
      entries: [
        { salesman: "Karim", visitors: 12 },
        { salesman: "Rahim", visitors: 7 },
      ],
    });
  });

  const body = {
    entries: [
      { salesman: "Karim", visitors: 12 },
      { salesman: "Rahim", visitors: 7 },
    ],
  };

  it("saves with the right key and returns the day", async () => {
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ total: 19 });
    expect(service.saveShowroomDay).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "merge", entries: body.entries }),
      "app",
    );
  });

  it("refuses a missing or wrong key, and answers 503 when no key is configured", async () => {
    expect((await post(body, null)).status).toBe(401);
    expect((await post(body, "Bearer wrong")).status).toBe(401);
    expect((await post(body, KEY)).status).toBe(401);
    env.key = undefined;
    expect((await post(body)).status).toBe(503);
    expect(service.saveShowroomDay).not.toHaveBeenCalled();
  });

  it("rejects bad JSON, invalid entries and oversized bodies", async () => {
    expect((await post("{nope")).status).toBe(400);
    const invalid = await post({ entries: [{ salesman: "A", visitors: -3 }] });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      issues: [{ path: "entries.0.visitors" }],
    });
    expect((await post("x".repeat(20_000))).status).toBe(413);
    // The day is the server's call: a body with a date is refused.
    expect((await post({ ...body, date: "2026-11-01" })).status).toBe(400);
    expect(service.saveShowroomDay).not.toHaveBeenCalled();
  });

  it("GET returns a day and validates the date", async () => {
    service.getShowroomDay.mockResolvedValue({
      date: "2026-12-01",
      total: 3,
      entries: [{ salesman: "Karim", visitors: 3 }],
      updatedAt: null,
    });
    const ok = await GET(
      new NextRequest("https://example.com/api/showroom/visits?date=2026-12-01", {
        headers: { authorization: `Bearer ${KEY}` },
      }),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      date: "2026-12-01",
      total: 3,
      entries: [{ salesman: "Karim", visitors: 3 }],
      updatedAt: null,
    });
    const bad = await GET(
      new NextRequest("https://example.com/api/showroom/visits?date=yesterday", {
        headers: { authorization: `Bearer ${KEY}` },
      }),
    );
    expect(bad.status).toBe(400);
  });
});
