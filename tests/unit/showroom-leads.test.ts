// Showroom visitor leads (ADR-112): the shared schema, the stats, CSV safety and the app API.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  leadOptions,
  leadToInput,
  normalizeBdMobile,
  parseLead,
  parseLeadCreate,
  type LeadData,
} from "@/lib/showroom-leads";
import { csvCell, leadStats, toCsv, type LeadStatInput } from "@/lib/showroom-lead-stats";

const TODAY = "2026-12-05";
const base = { salesman: "  Karim  Uddin ", interests: ["sofa"], status: "browsing" };

function ok(input: unknown): LeadData {
  const r = parseLead(input, TODAY);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.data;
}
function issues(input: unknown): string[] {
  const r = parseLead(input, TODAY);
  return r.ok ? [] : r.issues.map((i) => i.path);
}

describe("lead schema", () => {
  it("normalises the salesman, defaults visitors to 1 and keeps nulls tidy", () => {
    const lead = ok(base);
    expect(lead).toMatchObject({
      salesman: "Karim Uddin",
      visitors: 1,
      name: null,
      phone: null,
      amount: null,
      lostReason: null,
      followUpAt: null,
      details: {},
    });
  });

  it("requires the block of the chosen status", () => {
    expect(issues({ ...base, status: "sold" })).toContain("sold");
    expect(issues({ ...base, status: "advance" })).toContain("advance");
    expect(issues({ ...base, status: "lost" })).toContain("lost");
    expect(issues({ ...base, status: "lost", lost: { reason: "nope" } })).toContain("lost.reason");
    expect(issues({ ...base, status: "won" })).toContain("status");
  });

  it("stores the sale amount, the lost reason and drops blocks of other statuses", () => {
    const sold = ok({
      ...base,
      status: "sold",
      sold: { amount: 125000, invoiceNo: " INV-7 " },
      lost: { reason: "price_high" },
    });
    expect(sold.amount).toBe(125000);
    expect(sold.details).toEqual({ sold: { amount: 125000, invoiceNo: "INV-7" } });

    const lost = ok({ ...base, status: "lost", lost: { reason: "price_high", competitor: "" } });
    expect(lost.lostReason).toBe("price_high");
    expect(lost.details).toEqual({ lost: { reason: "price_high" } });
  });

  it("uses the order total (or the advance) as the amount of an advance order", () => {
    expect(
      ok({ ...base, status: "advance", advance: { advance: 20000, total: 90000 } }).amount,
    ).toBe(90000);
    expect(ok({ ...base, status: "advance", advance: { advance: 20000 } }).amount).toBe(20000);
    expect(
      issues({ ...base, status: "advance", advance: { advance: 50000, total: 10000 } }),
    ).toContain("advance.total");
  });

  it("needs a phone for Hot and Follow-up and fills the call-back date", () => {
    expect(issues({ ...base, status: "hot" })).toContain("phone");
    const hot = ok({ ...base, status: "hot", phone: "+880 1711-111111" });
    expect(hot.phone).toBe("01711111111");
    expect(hot.followUpAt).toBe("2026-12-07");
    const later = ok({
      ...base,
      status: "follow_up",
      phone: "01811111111",
      followUp: { waitingFor: "family" },
    });
    expect(later.followUpAt).toBe("2026-12-12");
    expect(later.details.followUp).toEqual({ date: "2026-12-12", waitingFor: "family" });
  });

  it("refuses bad phones, empty interests and too many visitors", () => {
    expect(issues({ ...base, phone: "12345" })).toContain("phone");
    expect(issues({ ...base, interests: [] })).toContain("interests");
    expect(issues({ ...base, interests: ["boat"] })).toContain("interests.0");
    expect(issues({ ...base, visitors: 21 })).toContain("visitors");
    expect(issues({ ...base, visitors: 0 })).toContain("visitors");
  });

  it("keeps furniture and curtain fields only with a matching interest", () => {
    const both = ok({
      ...base,
      interests: ["sofa", "curtain", "sofa"],
      furniture: { room: "living", material: "" },
      curtain: { windows: 3, fabric: "blackout", measureVisit: false, measureDate: "2026-12-08" },
    });
    expect(both.interests).toEqual(["sofa", "curtain"]);
    expect(both.details.furniture).toEqual({ room: "living" });
    // No measurement visit: its date is dropped.
    expect(both.details.curtain).toEqual({ windows: 3, fabric: "blackout", measureVisit: false });

    const bedOnly = ok({ ...base, interests: ["lighting"], furniture: { room: "living" } });
    expect(bedOnly.details).toEqual({});
  });

  it("round-trips through leadToInput (edits and PATCH merges)", () => {
    const lead = ok({
      ...base,
      status: "hot",
      phone: "01711111111",
      interests: ["curtain"],
      curtain: { windows: 2 },
      note: "Grey fabric",
    });
    expect(ok(leadToInput(lead))).toEqual(lead);
  });
});

describe("normalizeBdMobile", () => {
  it.each([
    ["01711111111", "01711111111"],
    ["+8801711111111", "01711111111"],
    ["8801911-111111", "01911111111"],
    ["017 1111 1111", "01711111111"],
    ["01211111111", null],
    ["0171111111", null],
  ])("%s → %s", (input, expected) => {
    expect(normalizeBdMobile(input)).toBe(expected);
  });
});

describe("parseLeadCreate", () => {
  const clientId = "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e";
  it("needs a UUID clientId and refuses a date", () => {
    expect(parseLeadCreate({ ...base, clientId }, TODAY).ok).toBe(true);
    const noId = parseLeadCreate(base, TODAY);
    expect(noId.ok ? [] : noId.issues.map((i) => i.path)).toContain("clientId");
    const dated = parseLeadCreate({ ...base, clientId, date: "2026-11-01" }, TODAY);
    expect(dated.ok ? [] : dated.issues.map((i) => i.path)).toContain("date");
  });
});

describe("leadOptions", () => {
  it("serves every list with stable values and the status rules", () => {
    const o = leadOptions();
    expect(o.version).toBeGreaterThan(0);
    expect(o.statuses.map((s) => s.value)).toEqual([
      "sold",
      "advance",
      "hot",
      "follow_up",
      "browsing",
      "lost",
    ]);
    expect(o.statuses.find((s) => s.value === "hot")).toMatchObject({
      needsPhone: true,
      followUpDays: 2,
    });
    expect(o.interests.find((i) => i.value === "curtain")?.group).toBe("curtain");
    expect(o.interests.find((i) => i.value === "sofa")?.group).toBe("furniture");
    expect(o.lostReasons.length).toBeGreaterThan(5);
  });
});

// ---------- Stats and CSV ---------------------------------------------------------------------

const fact = (p: Partial<LeadStatInput>): LeadStatInput => ({
  salesmanKey: "karim",
  salesman: "Karim",
  visitors: 1,
  status: "browsing",
  amount: null,
  lostReason: null,
  source: null,
  interests: ["sofa"],
  productName: null,
  productTitle: null,
  details: {},
  ...p,
});

describe("leadStats", () => {
  it("counts outcomes, conversion, revenue, reasons and products", () => {
    const s = leadStats([
      fact({ status: "sold", amount: 100000, productName: "Oslo sofa", visitors: 2 }),
      fact({
        status: "advance",
        amount: 80000,
        productTitle: "Oslo Sofa",
        details: { advance: { advance: 20000, total: 80000 } },
      }),
      fact({ status: "lost", lostReason: "price_high", salesmanKey: "rahim", salesman: "Rahim" }),
      fact({ status: "hot", interests: ["curtain", "sofa"], source: "facebook" }),
    ]);
    expect(s).toMatchObject({
      leads: 4,
      people: 5,
      won: 2,
      open: 1,
      lost: 1,
      conversion: 50,
      revenue: 180000,
      advances: 20000,
    });
    expect(s.byStatus.map((r) => r.value)).toEqual([
      "sold",
      "advance",
      "hot",
      "follow_up",
      "browsing",
      "lost",
    ]);
    expect(s.lostReasons).toEqual([{ value: "price_high", label: "Price too high", count: 1 }]);
    expect(s.interests[0]).toMatchObject({ value: "sofa", count: 4 });
    expect(s.sources).toEqual([{ value: "facebook", label: "Facebook", count: 1 }]);
    // Same product, different case: one row.
    expect(s.products).toEqual([{ name: "Oslo sofa", count: 2, amount: 180000 }]);
    expect(s.salesmen[0]).toMatchObject({ salesman: "Karim", leads: 3, won: 2, conversion: 67 });
    expect(s.salesmen[1]).toMatchObject({ salesman: "Rahim", leads: 1, lost: 1, conversion: 0 });
  });

  it("handles no leads", () => {
    expect(leadStats([])).toMatchObject({ leads: 0, conversion: null, revenue: 0, products: [] });
  });
});

describe("CSV", () => {
  it("quotes and defuses formula-looking cells", () => {
    expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
    expect(
      toCsv([
        ["a", 1],
        [null, "b"],
      ]),
    ).toBe("a,1\r\n,b\r\n");
  });
});

// ---------- App API ---------------------------------------------------------------------------

const service = vi.hoisted(() => ({
  createLead: vi.fn(),
  getDayLeads: vi.fn(),
  getDueFollowUps: vi.fn(),
  getLead: vi.fn(),
  changeLead: vi.fn(),
  removeLead: vi.fn(),
  leadJson: (l: unknown) => l,
}));
vi.mock("@/server/services/showroom-lead.service", () => service);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ SHOWROOM_API_KEY: "k".repeat(40) }) }));

const leadsRoute = await import("@/app/api/showroom/leads/route");
const leadRoute = await import("@/app/api/showroom/leads/[id]/route");
const optionsRoute = await import("@/app/api/showroom/lead-options/route");
const { NextRequest } = await import("next/server");

const AUTH = { authorization: `Bearer ${"k".repeat(40)}`, "content-type": "application/json" };
const req = (url: string, init: { method?: string; body?: unknown; auth?: boolean } = {}) =>
  new NextRequest(`https://example.com${url}`, {
    method: init.method ?? "GET",
    headers: init.auth === false ? {} : AUTH,
    ...(init.body !== undefined
      ? { body: typeof init.body === "string" ? init.body : JSON.stringify(init.body) }
      : {}),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("showroom lead API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("serves the options with the key only", async () => {
    expect(
      (await optionsRoute.GET(req("/api/showroom/lead-options", { auth: false }))).status,
    ).toBe(401);
    const res = await optionsRoute.GET(req("/api/showroom/lead-options"));
    expect(res.status).toBe(200);
    expect((await res.json()).statuses).toHaveLength(6);
  });

  it("creates a lead (201), returns an existing one for a repeated clientId (200)", async () => {
    const body = {
      clientId: "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e",
      salesman: "Karim",
      visitors: 2,
      interests: ["sofa"],
      status: "sold",
      sold: { amount: 50000 },
    };
    service.createLead.mockResolvedValueOnce({ lead: { id: 1 }, created: true });
    const first = await leadsRoute.POST(req("/api/showroom/leads", { method: "POST", body }));
    expect(first.status).toBe(201);
    expect(service.createLead).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      expect.objectContaining({ salesman: "Karim", visitors: 2, amount: 50000 }),
      "app",
      body.clientId,
    );
    service.createLead.mockResolvedValueOnce({ lead: { id: 1 }, created: false });
    const again = await leadsRoute.POST(req("/api/showroom/leads", { method: "POST", body }));
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ created: false });
  });

  it("refuses invalid leads, bad JSON and big bodies without saving", async () => {
    const bad = await leadsRoute.POST(
      req("/api/showroom/leads", {
        method: "POST",
        body: { clientId: "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e", status: "lost", interests: [] },
      }),
    );
    expect(bad.status).toBe(400);
    const json = await bad.json();
    expect(json.issues.map((i: { path: string }) => i.path)).toEqual(
      expect.arrayContaining(["salesman", "interests"]),
    );
    expect(
      (await leadsRoute.POST(req("/api/showroom/leads", { method: "POST", body: "{nope" }))).status,
    ).toBe(400);
    expect(
      (
        await leadsRoute.POST(
          req("/api/showroom/leads", { method: "POST", body: "x".repeat(9000) }),
        )
      ).status,
    ).toBe(413);
    expect(service.createLead).not.toHaveBeenCalled();
  });

  it("lists a day's leads with filters", async () => {
    service.getDayLeads.mockResolvedValue([{ id: 1, visitors: 2 }]);
    const res = await leadsRoute.GET(req("/api/showroom/leads?status=lost&salesman=Karim%20Uddin"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ count: 1, visitors: 2 });
    expect(service.getDayLeads).toHaveBeenCalledWith(expect.any(String), {
      status: "lost",
      salesmanKey: "karim uddin",
    });
    expect((await leadsRoute.GET(req("/api/showroom/leads?status=maybe"))).status).toBe(400);
  });

  it("PATCH changes only today's leads or open follow-ups; DELETE passes the app rule on", async () => {
    service.changeLead.mockResolvedValue({ ok: true, lead: { id: 7 } });
    const res = await leadRoute.PATCH(
      req("/api/showroom/leads/7", {
        method: "PATCH",
        body: { status: "sold", sold: { amount: 1 } },
      }),
      ctx("7"),
    );
    expect(res.status).toBe(200);
    expect(service.changeLead).toHaveBeenCalledWith(
      7,
      { status: "sold", sold: { amount: 1 } },
      "app",
      { todayOnly: true },
    );
    expect(
      (
        await leadRoute.PATCH(
          req("/api/showroom/leads/abc", { method: "PATCH", body: {} }),
          ctx("abc"),
        )
      ).status,
    ).toBe(404);

    service.removeLead.mockResolvedValue({ ok: false, status: 403, error: "Only today's" });
    const del = await leadRoute.DELETE(
      req("/api/showroom/leads/7", { method: "DELETE" }),
      ctx("7"),
    );
    expect(del.status).toBe(403);
    expect(service.removeLead).toHaveBeenCalledWith(7, "app", { todayOnly: true });
  });
});
