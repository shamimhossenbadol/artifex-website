// Showroom leads (ADR-112, ADR-116): the short lead schema, the stats, CSV safety, connecting
// phones and the app API.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  leadOptions,
  parseLead,
  parseLeadCreate,
  readWaitingFor,
  type LeadData,
} from "@/lib/showroom-leads";
import {
  csvCell,
  dhakaSlot,
  leadStats,
  toCsv,
  type LeadStatInput,
} from "@/lib/showroom-lead-stats";

function ok(input: unknown): LeadData {
  const r = parseLead(input);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.data;
}
const issues = (input: unknown) => {
  const r = parseLead(input);
  return r.ok ? [] : r.issues.map((i) => i.path);
};

describe("lead schema", () => {
  it("has three statuses; the removed ones are refused (ADR-150)", () => {
    for (const status of ["advance", "hot", "browsing"]) {
      expect(issues({ salesman: "K", status, advanceAmount: 5000, interests: ["sofa"] })).toEqual([
        "status",
      ]);
    }
    // Answers the status doesn't ask for are dropped.
    expect(
      ok({
        salesman: "  Karim  Uddin ",
        status: "follow_up",
        waitingFor: "budget",
        advanceAmount: 5000,
        interests: ["sofa"],
        lostReason: "size",
        customerName: "Rina",
        customerPhone: "01712345678",
      }),
    ).toEqual({
      salesman: "Karim Uddin",
      status: "follow_up",
      interests: [],
      waitingFor: "budget",
      lostReason: null,
      customerName: null,
      customerPhone: null,
      soldPrice: null,
      advanceAmount: null,
    });
  });

  it("Sold needs the customer and the products; amount and advance are optional (ADR-144, ADR-154)", () => {
    expect(issues({ salesman: "K", status: "sold" })).toEqual([
      "customerName",
      "customerPhone",
      "interests",
    ]);
    expect(
      ok({
        salesman: "K",
        status: "sold",
        customerName: "  Rina   Akter ",
        customerPhone: "+880 1712-345678",
        interests: ["sofa", "cushion", "sofa"],
      }),
    ).toMatchObject({
      customerName: "Rina Akter",
      customerPhone: "01712345678",
      interests: ["sofa", "cushion"],
    });
    const sold = {
      salesman: "K",
      status: "sold",
      customerName: "R",
      interests: ["bed"],
    };
    expect(ok({ ...sold, customerPhone: "8801912345678" })).toMatchObject({
      customerPhone: "01912345678",
    });
    for (const bad of ["0171234567", "02712345678", "017123456789", "phone"]) {
      expect(issues({ ...sold, customerPhone: bad })).toEqual(["customerPhone"]);
    }
    // ADR-154: optional amount and advance (whole Taka; formatted values cleaned; advance <= amount).
    expect(ok({ ...sold, customerPhone: "01712345678" })).toMatchObject({
      soldPrice: null,
      advanceAmount: null,
    });
    expect(
      ok({
        ...sold,
        customerPhone: "01712345678",
        soldPrice: "৳ 45,000",
        advanceAmount: "Tk 10 000",
      }),
    ).toMatchObject({
      soldPrice: 45000,
      advanceAmount: 10000,
    });
    expect(
      ok({ ...sold, customerPhone: "01712345678", soldPrice: "", advanceAmount: 5000 }),
    ).toMatchObject({
      soldPrice: null,
      advanceAmount: 5000,
    });
    expect(
      issues({ ...sold, customerPhone: "01712345678", soldPrice: 1000, advanceAmount: 1500 }),
    ).toEqual(["advanceAmount"]);
    for (const badAmount of [0, -50, 12.5, 50_000_001, "abc"]) {
      expect(issues({ ...sold, customerPhone: "01712345678", soldPrice: badAmount })).toEqual([
        "soldPrice",
      ]);
      expect(issues({ ...sold, customerPhone: "01712345678", advanceAmount: badAmount })).toEqual([
        "advanceAmount",
      ]);
    }
  });

  it("asks each status its own question", () => {
    expect(issues({ salesman: "K", status: "follow_up" })).toEqual(["waitingFor"]);
    expect(issues({ salesman: "K", status: "lost" })).toEqual(["interests", "lostReason"]);
    expect(
      ok({ salesman: "K", status: "lost", lostReason: "price_high", interests: ["sofa", "sofa"] }),
    ).toMatchObject({ lostReason: "price_high", interests: ["sofa"] });
    expect(ok({ salesman: "K", status: "follow_up", waitingFor: "family" })).toMatchObject({
      waitingFor: "family",
      interests: [],
      soldPrice: null,
      advanceAmount: null,
    });
  });

  it("refuses unknown values and a missing salesman or status", () => {
    expect(issues({ salesman: " ", status: "follow_up", waitingFor: "family" })).toEqual([
      "salesman",
    ]);
    expect(issues({ salesman: "K" })).toEqual(["status"]);
    expect(
      issues({ salesman: "K", status: "lost", lostReason: "size", interests: ["boat"] }),
    ).toEqual(["interests.0"]);
    expect(issues({ salesman: "K", status: "lost", lostReason: "x", interests: ["bed"] })).toEqual([
      "lostReason",
    ]);
  });

  it("app create: needs a UUID clientId and refuses a date", () => {
    const body = {
      clientId: "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e",
      salesman: "K",
      status: "sold",
      customerName: "Rina",
      customerPhone: "01712345678",
      soldPrice: 45000,
      advanceAmount: 10000,
      interests: ["dressing_table"],
    };
    expect(parseLeadCreate(body).ok).toBe(true);
    expect(parseLeadCreate({ ...body, clientId: "x" }).ok).toBe(false);
    expect(parseLeadCreate({ ...body, date: "2026-12-01" }).ok).toBe(false);
  });

  it("reads waiting-for from stored details", () => {
    expect(readWaitingFor({ waitingFor: "budget" })).toBe("budget");
    expect(readWaitingFor({ followUp: { waitingFor: "family" } })).toBe("family");
    expect(readWaitingFor(null)).toBeNull();
  });

  it("serves the app the phone's salesman and every list", () => {
    const o = leadOptions("Karim");
    expect(o.salesman).toBe("Karim");
    expect(o.statuses.map((s) => s.value)).toEqual(["sold", "follow_up", "lost"]);
    expect(o.statuses.find((s) => s.value === "lost")?.asks).toEqual(["lostReason", "interests"]);
    expect(o.statuses.find((s) => s.value === "sold")?.asks).toEqual(["customer", "interests"]);
    // ADR-146: the full product list; old stored values are kept.
    const products = o.interests.map((i) => i.label);
    for (const p of ["Curtain", "Fabric", "Sofa", "Cushion", "Bed", "Mattress", "Dining", "Chair"])
      expect(products).toContain(p);
    for (const p of ["Almira", "Wardrobe", "Dressing table", "Center table", "Side table"])
      expect(products).toContain(p);
    expect(products).toContain("Chandelier");
    expect(o.interests.map((i) => i.value)).toEqual(
      expect.arrayContaining(["sofa", "bed", "dining", "chair", "wardrobe", "curtain", "lighting"]),
    );
  });
});

// ---------- Insights --------------------------------------------------------------------------

// Saturday 5 Dec 2026, 17:30 in Dhaka (11:30 UTC).
const SAT_5PM = new Date("2026-12-05T11:30:00Z");
const fact = (over: Partial<LeadStatInput>): LeadStatInput => ({
  salesmanKey: "karim",
  salesman: "Karim",
  status: "lost",
  interests: ["sofa"],
  waitingFor: null,
  lostReason: null,
  createdAt: SAT_5PM,
  ...over,
});

describe("leadStats", () => {
  it("places a lead on its Dhaka weekday and hour (Saturday first)", () => {
    expect(dhakaSlot(SAT_5PM)).toEqual({ weekday: 0, hour: 17 });
    // 23:30 UTC Friday is 05:30 Saturday in Dhaka.
    expect(dhakaSlot(new Date("2026-12-04T23:30:00Z"))).toEqual({ weekday: 0, hour: 5 });
  });

  it("counts outcomes, demand, fixable lost sales, the matrix and salesmen", () => {
    const s = leadStats([
      fact({ status: "sold", interests: [], soldPrice: 45000, advanceAmount: 10000 }),
      fact({
        status: "follow_up",
        interests: [],
        waitingFor: "budget",
        salesmanKey: "rahim",
        salesman: "Rahim",
        soldPrice: 99999,
        advanceAmount: 5000,
      }),
      fact({ status: "lost", lostReason: "price_high", interests: ["sofa"] }),
      fact({ status: "lost", lostReason: "price_high", interests: ["sofa", "bed"] }),
      fact({ status: "lost", lostReason: "bought_elsewhere", interests: ["bed"] }),
      fact({ status: "follow_up", interests: [], waitingFor: "family" }),
      fact({ status: "sold", interests: ["dining"] }),
      fact({ status: "sold", interests: ["sofa"] }),
    ]);
    // Only Sold is a sale (ADR-144).
    expect(s).toMatchObject({ leads: 8, won: 3, lost: 3, followUp: 2, conversion: 38 });
    expect(s.byStatus.map((b) => [b.value, b.count])).toEqual([
      ["sold", 3],
      ["follow_up", 2],
      ["lost", 3],
    ]);
    expect(s.salesmen.find((r) => r.salesman === "Rahim")).toMatchObject({
      won: 0,
      soldAmount: 0,
      advanceAmount: 0,
    });
    expect(s.soldAmount).toBe(45000);
    expect(s.advanceAmount).toBe(10000);
    expect(s.salesmen.find((r) => r.salesman === "Karim")).toMatchObject({
      soldAmount: 45000,
      advanceAmount: 10000,
    });
    expect(s.lossRate).toBe(38);
    expect(s.fixableLost).toBe(2);
    expect(s.fixableShare).toBe(67);
    expect(s.lostReasons[0]).toMatchObject({ value: "price_high", count: 2, fixable: true });
    expect(s.lostReasons[1]).toMatchObject({ value: "bought_elsewhere", fixable: false });
    expect(s.demand[0]).toMatchObject({ value: "sofa", count: 3 });
    // Rows: sofa (2 lost), bed (2 lost); columns: price, bought elsewhere.
    expect(s.matrix.rows.map((r) => [r.value, r.lost, r.asked])).toEqual([
      ["sofa", 2, 3],
      ["bed", 2, 2],
    ]);
    expect(s.matrix.cells).toEqual([
      [2, 0],
      [1, 1],
    ]);
    expect(s.waitingFor).toEqual([
      { value: "family", label: "Family decision", count: 1, share: 50 },
      { value: "budget", label: "Salary / budget", count: 1, share: 50 },
    ]);
    expect(s.heat[0]![17]).toBe(8);
    expect(s.byWeekday[0]).toBe(8);
    expect(s.salesmen[0]).toMatchObject({
      salesman: "Karim",
      leads: 7,
      won: 3,
      lost: 3,
      fixableLost: 2,
      open: 1,
    });
  });

  it("handles no leads", () => {
    const s = leadStats([]);
    expect(s).toMatchObject({ leads: 0, conversion: null, lossRate: null, fixableShare: null });
  });
});

describe("CSV", () => {
  it("quotes and defuses formula-looking cells", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell(null)).toBe("");
    expect(
      toCsv([
        ["a", 1],
        [null, "b"],
      ]),
    ).toBe("a,1\r\n,b\r\n");
  });
});

// ---------- Connecting phones -----------------------------------------------------------------

const deviceRepo = vi.hoisted(() => ({
  countPairFailures: vi.fn(),
  createPairCode: vi.fn(),
  deactivateSalesman: vi.fn(),
  deleteDevice: vi.fn(),
  findDeviceByToken: vi.fn(),
  findSalesmenWithPhones: vi.fn(),
  findActiveSalesmanNames: vi.fn(),
  pairWithCode: vi.fn(),
  recordPairFailure: vi.fn(),
  upsertSalesman: vi.fn(),
}));
vi.mock("@/server/repositories/showroom-device.repo", () => deviceRepo);
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  connection: vi.fn(),
}));

const devices = await import("@/server/services/showroom-device.service");

describe("phone connect codes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("makes a 6-digit code, stores only its hash, valid 15 minutes", async () => {
    deviceRepo.createPairCode.mockResolvedValue(true);
    const now = new Date("2026-12-05T10:00:00Z");
    const made = await devices.makePairCode(3, now);
    expect(made?.code).toMatch(/^\d{6}$/);
    expect(made?.expiresAt.toISOString()).toBe("2026-12-05T10:15:00.000Z");
    const [id, hash] = deviceRepo.createPairCode.mock.calls[0]!;
    expect(id).toBe(3);
    expect(hash).toBe(devices.sha256(made!.code));
    expect(hash).not.toContain(made!.code);
  });

  it("gives a connected phone a token, hashed in the database", async () => {
    deviceRepo.countPairFailures.mockResolvedValue(0);
    deviceRepo.pairWithCode.mockResolvedValue("Karim");
    const result = await devices.pairPhone("123456", "Mozilla/5.0 (Linux; Android 14) Mobile");
    expect(result).toMatchObject({ ok: true, salesman: "Karim" });
    const token = result.ok ? result.token : "";
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(deviceRepo.pairWithCode).toHaveBeenCalledWith(
      devices.sha256("123456"),
      devices.sha256(token),
      "Android phone",
      expect.any(Date),
    );
  });

  it("counts wrong codes and pauses connecting after too many", async () => {
    deviceRepo.countPairFailures.mockResolvedValue(0);
    deviceRepo.pairWithCode.mockResolvedValue(null);
    expect(await devices.pairPhone("000000", null)).toEqual({ ok: false, reason: "wrong" });
    expect(deviceRepo.recordPairFailure).toHaveBeenCalledTimes(1);
    deviceRepo.countPairFailures.mockResolvedValue(devices.PAIR_MAX_FAILURES);
    expect(await devices.pairPhone("123456", null)).toEqual({ ok: false, reason: "locked" });
    expect(deviceRepo.pairWithCode).toHaveBeenCalledTimes(1);
  });

  it("only looks up well-formed tokens", async () => {
    expect(await devices.phoneSalesman("short")).toBeNull();
    expect(deviceRepo.findDeviceByToken).not.toHaveBeenCalled();
  });
});

// ---------- App API ---------------------------------------------------------------------------

const leadService = vi.hoisted(() => ({
  createLead: vi.fn(),
  leadJson: (l: unknown) => l,
}));
vi.mock("@/server/services/showroom-lead.service", () => leadService);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const leadsRoute = await import("@/app/api/showroom/leads/route");
const pairRoute = await import("@/app/api/showroom/pair/route");
const { NextRequest } = await import("next/server");

const TOKEN = "t".repeat(43);
const req = (url: string, init: { method?: string; body?: unknown; token?: string | null } = {}) =>
  new NextRequest(`https://example.com${url}`, {
    method: init.method ?? "GET",
    headers: {
      "content-type": "application/json",
      ...(init.token === null ? {} : { authorization: `Bearer ${init.token ?? TOKEN}` }),
    },
    ...(init.body !== undefined
      ? { body: typeof init.body === "string" ? init.body : JSON.stringify(init.body) }
      : {}),
  });

describe("salesmen's app API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deviceRepo.findDeviceByToken.mockImplementation(async (hash: string) =>
      hash === devices.sha256(TOKEN) ? { id: 1, salesman: "Karim" } : null,
    );
  });

  it("refuses requests without a connected phone", async () => {
    expect((await leadsRoute.GET(req("/api/showroom/leads", { token: null }))).status).toBe(401);
    expect(
      (await leadsRoute.GET(req("/api/showroom/leads", { token: "u".repeat(43) }))).status,
    ).toBe(401);
    const res = await leadsRoute.POST(
      req("/api/showroom/leads", { method: "POST", token: null, body: { status: "sold" } }),
    );
    expect(res.status).toBe(401);
    expect(leadService.createLead).not.toHaveBeenCalled();
  });

  it("tells the phone who it belongs to", async () => {
    const res = await leadsRoute.GET(req("/api/showroom/leads"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ salesman: "Karim", version: 8 });
  });

  it("logs a lead under the phone's salesman, whatever the body says", async () => {
    leadService.createLead.mockResolvedValue({ lead: { id: 9 }, created: true });
    const body = {
      clientId: "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e",
      salesman: "Someone Else",
      status: "lost",
      lostReason: "price_high",
      interests: ["sofa"],
    };
    const res = await leadsRoute.POST(req("/api/showroom/leads", { method: "POST", body }));
    expect(res.status).toBe(201);
    const [, lead, by, clientId] = leadService.createLead.mock.calls[0]!;
    expect(lead).toMatchObject({ salesman: "Karim", status: "lost", lostReason: "price_high" });
    expect(by).toBe("app");
    expect(clientId).toBe(body.clientId);

    leadService.createLead.mockResolvedValue({ lead: { id: 9 }, created: false });
    expect(
      (await leadsRoute.POST(req("/api/showroom/leads", { method: "POST", body }))).status,
    ).toBe(200);
  });

  it("refuses invalid leads, bad JSON and big bodies without saving", async () => {
    const invalid = await leadsRoute.POST(
      req("/api/showroom/leads", {
        method: "POST",
        body: {
          clientId: "6f1c2b0e-8a3d-4c55-9f7e-1d2a3b4c5d6e",
          status: "lost",
          lostReason: "size",
        },
      }),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).issues).toEqual([
      { path: "interests", message: "Pick at least one thing they came for" },
    ]);
    expect(
      (await leadsRoute.POST(req("/api/showroom/leads", { method: "POST", body: "{x" }))).status,
    ).toBe(400);
    expect(
      (
        await leadsRoute.POST(
          req("/api/showroom/leads", { method: "POST", body: "x".repeat(9000) }),
        )
      ).status,
    ).toBe(413);
    expect(leadService.createLead).not.toHaveBeenCalled();
  });

  it("connects a phone with a code: 200, 400 wrong, 429 locked", async () => {
    deviceRepo.countPairFailures.mockResolvedValue(0);
    deviceRepo.pairWithCode.mockResolvedValue("Karim");
    const ok = await pairRoute.POST(
      req("/api/showroom/pair", { method: "POST", token: null, body: { code: "123 456" } }),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ salesman: "Karim" });

    expect(
      (
        await pairRoute.POST(
          req("/api/showroom/pair", { method: "POST", token: null, body: { code: "12" } }),
        )
      ).status,
    ).toBe(400);
    deviceRepo.pairWithCode.mockResolvedValue(null);
    expect(
      (
        await pairRoute.POST(
          req("/api/showroom/pair", { method: "POST", token: null, body: { code: "999999" } }),
        )
      ).status,
    ).toBe(400);
    deviceRepo.countPairFailures.mockResolvedValue(10);
    expect(
      (
        await pairRoute.POST(
          req("/api/showroom/pair", { method: "POST", token: null, body: { code: "999999" } }),
        )
      ).status,
    ).toBe(429);
  });
});
