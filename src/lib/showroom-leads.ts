// Showroom visitor leads (ADR-112, docs/features/showroom-leads.md): who walked in, what they came
// for and what happened. Every option list lives here and is served to the Android app
// (GET /api/showroom/lead-options), so a new reason or fabric needs no app update. One Zod schema
// validates both the app API and the admin form.
import { z } from "zod";
import { addDays, dhakaToday, isRealDay, normalizeSalesman } from "@/lib/showroom";

/** Bumped whenever a list below changes, so the app knows to refresh its cached copy. */
export const LEAD_OPTIONS_VERSION = 1;

export const MAX_LEAD_VISITORS = 20;
export const MAX_LEAD_AMOUNT = 100_000_000;
export const MAX_LEAD_NOTE = 500;
export const MAX_LEAD_BODY_BYTES = 8_192;
/** Leads the app may list or change: today's, plus this many days back for follow-ups. */
export const LEAD_LIST_DAYS = 400;

type Option<V extends string> = { value: V; label: string };
const opts = <const V extends string>(list: readonly Option<V>[]) => list;
const values = <V extends string>(list: readonly Option<V>[]) =>
  list.map((o) => o.value) as [V, ...V[]];

export const LEAD_STATUSES = opts([
  { value: "sold", label: "Sold" },
  { value: "advance", label: "Advance paid" },
  { value: "hot", label: "Hot" },
  { value: "follow_up", label: "Follow-up" },
  { value: "browsing", label: "Just browsing" },
  { value: "lost", label: "Lost" },
]);
export type LeadStatus = (typeof LEAD_STATUSES)[number]["value"];

/** What each status means, for the form's hint line. */
export const LEAD_STATUS_HINTS: Record<LeadStatus, string> = {
  sold: "Bought today",
  advance: "Ordered and paid an advance",
  hot: "Very likely, will decide within days",
  follow_up: "Interested, needs time",
  browsing: "No real intent today",
  lost: "Won't buy from us",
};

/** Statuses that need a call back (phone required, follow-up date). */
export const FOLLOW_UP_STATUSES: readonly LeadStatus[] = ["hot", "follow_up"];
/** Days until the default follow-up date. */
export const FOLLOW_UP_DEFAULT_DAYS: Record<"hot" | "follow_up", number> = { hot: 2, follow_up: 7 };
/** Statuses that count as a sale (amount, conversion). */
export const WON_STATUSES: readonly LeadStatus[] = ["sold", "advance"];

export const LOST_REASONS = opts([
  { value: "price_high", label: "Price too high" },
  { value: "size", label: "Size didn't fit" },
  { value: "design", label: "Design not found" },
  { value: "colour_fabric", label: "Colour / fabric not available" },
  { value: "delivery", label: "Delivery too slow" },
  { value: "quality", label: "Quality concern" },
  { value: "bought_elsewhere", label: "Bought elsewhere" },
  { value: "comparing", label: "Just comparing" },
  { value: "custom", label: "Custom request we can't do" },
  { value: "other", label: "Other" },
]);

export const LEAD_INTERESTS = opts([
  { value: "sofa", label: "Sofa" },
  { value: "bed", label: "Bed" },
  { value: "dining", label: "Dining" },
  { value: "chair", label: "Chair" },
  { value: "wardrobe", label: "Wardrobe & storage" },
  { value: "curtain", label: "Curtain" },
  { value: "lighting", label: "Chandelier & lighting" },
  { value: "other", label: "Other" },
]);
export type LeadInterest = (typeof LEAD_INTERESTS)[number]["value"];
/** Interests that open the furniture fields. */
export const FURNITURE_INTERESTS: readonly LeadInterest[] = [
  "sofa",
  "bed",
  "dining",
  "chair",
  "wardrobe",
];

export const LEAD_SOURCES = opts([
  { value: "passing", label: "Passing by" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "google", label: "Google / Maps" },
  { value: "referral", label: "Friend or family" },
  { value: "returning", label: "Returning customer" },
  { value: "website", label: "Website" },
  { value: "other", label: "Other" },
]);

export const LEAD_BUDGETS = opts([
  { value: "under_25k", label: "Under ৳25k" },
  { value: "25k_50k", label: "৳25–50k" },
  { value: "50k_1l", label: "৳50k–1 lakh" },
  { value: "1l_2l", label: "৳1–2 lakh" },
  { value: "over_2l", label: "Over ৳2 lakh" },
]);

export const CONTACT_BY = opts([
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
]);

export const WAITING_FOR = opts([
  { value: "family", label: "Family decision" },
  { value: "budget", label: "Salary / budget" },
  { value: "comparing", label: "Comparing shops" },
  { value: "measurement", label: "Home measurement" },
  { value: "other", label: "Other" },
]);

export const FURNITURE_ROOMS = opts([
  { value: "living", label: "Living" },
  { value: "bedroom", label: "Bedroom" },
  { value: "dining", label: "Dining" },
  { value: "kids", label: "Kids" },
  { value: "office", label: "Office" },
]);

export const FURNITURE_MATERIALS = opts([
  { value: "segun", label: "Segun (teak)" },
  { value: "mehogoni", label: "Mehogoni" },
  { value: "oak", label: "Oak" },
  { value: "engineered", label: "Engineered wood" },
  { value: "fabric", label: "Fabric" },
  { value: "leatherette", label: "Leatherette" },
]);

export const FURNITURE_SIZES = opts([
  { value: "sofa_2", label: "Sofa 2 seats" },
  { value: "sofa_3", label: "Sofa 3 seats" },
  { value: "sofa_3_2", label: "Sofa 3+2" },
  { value: "sofa_3_2_1", label: "Sofa 3+2+1" },
  { value: "sofa_l", label: "Sofa L-shape" },
  { value: "bed_single", label: "Bed single" },
  { value: "bed_semi_double", label: "Bed semi-double" },
  { value: "bed_queen", label: "Bed queen" },
  { value: "bed_king", label: "Bed king" },
  { value: "standard", label: "Standard size" },
  { value: "custom", label: "Custom size" },
]);

export const CURTAIN_FABRICS = opts([
  { value: "blackout", label: "Blackout" },
  { value: "sheer", label: "Sheer" },
  { value: "velvet", label: "Velvet" },
  { value: "linen", label: "Linen" },
  { value: "jacquard", label: "Jacquard" },
  { value: "not_sure", label: "Not sure" },
]);

export const CURTAIN_FITTINGS = opts([
  { value: "track", label: "Track" },
  { value: "rod", label: "Rod" },
  { value: "not_sure", label: "Not sure" },
]);

/** Every list, for the app (GET /api/showroom/lead-options) and the admin form. */
export function leadOptions() {
  return {
    version: LEAD_OPTIONS_VERSION,
    statuses: LEAD_STATUSES.map((s) => ({
      ...s,
      hint: LEAD_STATUS_HINTS[s.value],
      needsPhone: FOLLOW_UP_STATUSES.includes(s.value),
      followUpDays:
        s.value === "hot" || s.value === "follow_up" ? FOLLOW_UP_DEFAULT_DAYS[s.value] : null,
    })),
    lostReasons: LOST_REASONS,
    interests: LEAD_INTERESTS.map((i) => ({
      ...i,
      group:
        i.value === "curtain"
          ? "curtain"
          : FURNITURE_INTERESTS.includes(i.value)
            ? "furniture"
            : null,
    })),
    sources: LEAD_SOURCES,
    budgets: LEAD_BUDGETS,
    contactBy: CONTACT_BY,
    waitingFor: WAITING_FOR,
    furniture: { rooms: FURNITURE_ROOMS, materials: FURNITURE_MATERIALS, sizes: FURNITURE_SIZES },
    curtain: { fabrics: CURTAIN_FABRICS, fittings: CURTAIN_FITTINGS },
    limits: { maxVisitors: MAX_LEAD_VISITORS, maxNote: MAX_LEAD_NOTE },
  };
}

/** "label" for a stored value of any list, falling back to the value. */
export function optionLabel(list: readonly { value: string; label: string }[], value: string) {
  return list.find((o) => o.value === value)?.label ?? value;
}

// ---------- Validation ------------------------------------------------------------------------

/** Bangladeshi mobile → "01XXXXXXXXX" (accepts +880 / 880 / spaces / dashes). */
export function normalizeBdMobile(value: string): string | null {
  const digits = value.replace(/[\s\-()]/g, "").replace(/^\+/, "");
  const local = digits.startsWith("880") ? `0${digits.slice(3)}` : digits;
  return /^01[3-9]\d{8}$/.test(local) ? local : null;
}

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const text = (max: number, label: string) =>
  z.preprocess(
    blank,
    z
      .string()
      .transform((v) => v.trim().replace(/\s+/g, " "))
      .pipe(z.string().max(max, `Keep ${label} under ${max} characters`))
      .optional(),
  );
const optionalEnum = <V extends string>(list: readonly Option<V>[], label: string) =>
  z.preprocess(blank, z.enum(values(list), { error: `Pick a ${label} from the list` }).optional());
const amount = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be whole taka`)
    .min(0, `${label} can't be negative`)
    .max(MAX_LEAD_AMOUNT, `${label} is too large`);
const day = (label: string) =>
  z.preprocess(
    blank,
    z.string().refine(isRealDay, `${label}: use a date like 2026-12-08`).optional(),
  );

const soldSchema = z.object({
  amount: amount("Amount"),
  invoiceNo: text(30, "the invoice number"),
  deliveryDate: day("Delivery date"),
});
const advanceSchema = z.object({
  advance: amount("Advance"),
  total: z.preprocess((v) => (v === null ? undefined : v), amount("Total").optional()),
  deliveryDate: day("Delivery date"),
});
const followUpSchema = z.object({
  date: day("Follow-up date"),
  contactBy: optionalEnum(CONTACT_BY, "contact method"),
  waitingFor: optionalEnum(WAITING_FOR, "reason they're waiting"),
});
const lostSchema = z.object({
  reason: z.enum(values(LOST_REASONS), { error: "Pick why the sale was lost" }),
  competitor: text(80, "the competitor"),
  wouldWin: text(200, "what would have won them"),
});
const furnitureSchema = z.object({
  room: optionalEnum(FURNITURE_ROOMS, "room"),
  material: optionalEnum(FURNITURE_MATERIALS, "material"),
  size: optionalEnum(FURNITURE_SIZES, "size"),
});
const curtainSchema = z.object({
  windows: z.preprocess(
    (v) => (v === null ? undefined : v),
    z
      .number({ error: "Windows must be a number" })
      .int("Windows must be a whole number")
      .min(1, "At least 1 window")
      .max(50, "Up to 50 windows")
      .optional(),
  ),
  fabric: optionalEnum(CURTAIN_FABRICS, "fabric"),
  fitting: optionalEnum(CURTAIN_FITTINGS, "fitting"),
  measureVisit: z.boolean().optional(),
  measureDate: day("Measurement date"),
});

const nullable = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === null ? undefined : v), schema.optional());

/** The fields a lead is made of (create, or the merged result of an update). */
const leadFields = z.object({
  salesman: z
    .string({ error: "Add the salesman's name" })
    .transform((v) => normalizeSalesman(v).salesman)
    .pipe(z.string().min(1, "Add the salesman's name").max(60, "Keep names under 60 characters")),
  visitors: z
    .number({ error: "visitors must be a whole number" })
    .int("visitors must be a whole number")
    .min(1, "At least 1 visitor")
    .max(MAX_LEAD_VISITORS, `Up to ${MAX_LEAD_VISITORS} visitors in one group`)
    .default(1),
  name: text(80, "the name"),
  phone: z.preprocess(
    blank,
    z
      .string()
      .transform((v, ctx) => {
        const phone = normalizeBdMobile(v);
        if (!phone) {
          ctx.addIssue({ code: "custom", message: "Use a Bangladeshi mobile like 01711111111" });
          return z.NEVER;
        }
        return phone;
      })
      .optional(),
  ),
  interests: z
    .array(z.enum(values(LEAD_INTERESTS), { error: "Pick interests from the list" }))
    .min(1, "Pick at least one thing they came for")
    .max(LEAD_INTERESTS.length)
    .transform((list) => [...new Set(list)]),
  productId: nullable(z.number().int().positive("Pick a product from the list")),
  productName: text(150, "the product name"),
  status: z.enum(values(LEAD_STATUSES), { error: "Pick a lead status" }),
  sold: nullable(soldSchema),
  advance: nullable(advanceSchema),
  followUp: nullable(followUpSchema),
  lost: nullable(lostSchema),
  source: optionalEnum(LEAD_SOURCES, "source"),
  budget: optionalEnum(LEAD_BUDGETS, "budget"),
  furniture: nullable(furnitureSchema),
  curtain: nullable(curtainSchema),
  note: text(MAX_LEAD_NOTE, "the note"),
});

export type LeadFieldsInput = z.input<typeof leadFields>;

/** A validated lead, ready to store: only the block matching its status is kept. */
export type LeadData = {
  salesman: string;
  visitors: number;
  name: string | null;
  phone: string | null;
  interests: LeadInterest[];
  productId: number | null;
  productName: string | null;
  status: LeadStatus;
  amount: number | null;
  lostReason: string | null;
  followUpAt: string | null;
  source: string | null;
  budget: string | null;
  note: string | null;
  details: LeadDetails;
};

export type LeadDetails = {
  sold?: z.output<typeof soldSchema>;
  advance?: z.output<typeof advanceSchema>;
  followUp?: z.output<typeof followUpSchema>;
  lost?: z.output<typeof lostSchema>;
  furniture?: z.output<typeof furnitureSchema>;
  curtain?: z.output<typeof curtainSchema>;
};

const prune = <T extends Record<string, unknown>>(o: T | undefined): T | undefined => {
  if (!o) return undefined;
  const kept = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  return Object.keys(kept).length ? (kept as T) : undefined;
};

/**
 * The lead schema. `today` (Dhaka) fills a missing follow-up date (+2 days for Hot, +7 for
 * Follow-up). The block for the chosen status is required (Sold → amount, Advance → advance,
 * Lost → reason); blocks for other statuses are dropped. Hot and Follow-up need a phone number.
 * Furniture and curtain fields are kept only when a matching interest is picked.
 */
export function leadSchema(today: string = dhakaToday()) {
  return leadFields
    .superRefine((lead, ctx) => {
      const need = (block: "sold" | "advance" | "lost", message: string) => {
        if (!lead[block]) ctx.addIssue({ code: "custom", message, path: [block] });
      };
      if (lead.status === "sold") need("sold", "Add the sale amount");
      if (lead.status === "advance") need("advance", "Add the advance paid");
      if (lead.status === "lost") need("lost", "Pick why the sale was lost");
      if (FOLLOW_UP_STATUSES.includes(lead.status) && !lead.phone) {
        ctx.addIssue({
          code: "custom",
          message: "Add a phone number to follow up",
          path: ["phone"],
        });
      }
      if (lead.advance?.total !== undefined && lead.advance.total < lead.advance.advance) {
        ctx.addIssue({
          code: "custom",
          message: "The total can't be less than the advance",
          path: ["advance", "total"],
        });
      }
    })
    .transform((lead): LeadData => {
      const status = lead.status;
      const followsUp = status === "hot" || status === "follow_up";
      const followUp = followsUp
        ? {
            ...prune(lead.followUp),
            date: lead.followUp?.date ?? addDays(today, FOLLOW_UP_DEFAULT_DAYS[status]),
          }
        : undefined;
      const furniture = lead.interests.some((i) => FURNITURE_INTERESTS.includes(i))
        ? prune(lead.furniture)
        : undefined;
      const curtain = lead.interests.includes("curtain") ? prune(lead.curtain) : undefined;
      if (curtain && !curtain.measureVisit) delete curtain.measureDate;
      const details: LeadDetails = {
        ...(status === "sold" && lead.sold ? { sold: prune(lead.sold) } : {}),
        ...(status === "advance" && lead.advance ? { advance: prune(lead.advance) } : {}),
        ...(followUp ? { followUp } : {}),
        ...(status === "lost" && lead.lost ? { lost: prune(lead.lost) } : {}),
        ...(furniture ? { furniture } : {}),
        ...(curtain ? { curtain } : {}),
      };
      const amountValue =
        status === "sold"
          ? (lead.sold?.amount ?? null)
          : status === "advance"
            ? (lead.advance?.total ?? lead.advance?.advance ?? null)
            : null;
      return {
        salesman: lead.salesman,
        visitors: lead.visitors,
        name: lead.name ?? null,
        phone: lead.phone ?? null,
        interests: lead.interests,
        productId: lead.productId ?? null,
        productName: lead.productName ?? null,
        status,
        amount: amountValue,
        lostReason: status === "lost" ? (lead.lost?.reason ?? null) : null,
        followUpAt: followUp?.date ?? null,
        source: lead.source ?? null,
        budget: lead.budget ?? null,
        note: lead.note ?? null,
        details,
      };
    });
}

export type LeadIssue = { path: string; message: string };
export type LeadParse<T> = { ok: true; data: T } | { ok: false; issues: LeadIssue[] };

const issuesOf = (error: z.ZodError): LeadIssue[] =>
  error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));

/** Validates lead fields (admin form, PATCH merge result). */
export function parseLead(input: unknown, today: string = dhakaToday()): LeadParse<LeadData> {
  const parsed = leadSchema(today).safeParse(input);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, issues: issuesOf(parsed.error) };
}

const createEnvelope = z.looseObject({
  clientId: z.uuid({ error: "clientId must be a UUID made by the app" }),
  date: z
    .never({ error: "Don't send a date: the server records leads for today (Dhaka time)" })
    .optional(),
});

/**
 * Body of POST /api/showroom/leads: the lead plus the app's `clientId` (a retry with the same id
 * returns the lead already saved). The server picks the day (today in Dhaka), as for counts.
 */
export function parseLeadCreate(
  body: unknown,
  today: string = dhakaToday(),
): LeadParse<{ clientId: string; lead: LeadData }> {
  const envelope = createEnvelope.safeParse(body);
  if (!envelope.success) return { ok: false, issues: issuesOf(envelope.error) };
  const { clientId, date: _date, ...rest } = envelope.data;
  void _date;
  const lead = parseLead(rest, today);
  return lead.ok ? { ok: true, data: { clientId, lead: lead.data } } : lead;
}

/** A stored lead turned back into form/API input (for edits and PATCH merges). */
export function leadToInput(lead: LeadData): LeadFieldsInput {
  return {
    salesman: lead.salesman,
    visitors: lead.visitors,
    name: lead.name ?? undefined,
    phone: lead.phone ?? undefined,
    interests: lead.interests,
    productId: lead.productId ?? undefined,
    productName: lead.productName ?? undefined,
    status: lead.status,
    source: lead.source ?? undefined,
    budget: lead.budget ?? undefined,
    note: lead.note ?? undefined,
    ...lead.details,
  };
}

/** Keys the app may send in a PATCH (top-level replace, the rest is kept). */
export const LEAD_PATCH_KEYS = [
  "salesman",
  "visitors",
  "name",
  "phone",
  "interests",
  "productId",
  "productName",
  "status",
  "sold",
  "advance",
  "followUp",
  "lost",
  "source",
  "budget",
  "furniture",
  "curtain",
  "note",
] as const;

/** Lead list filters (API query and admin). */
export const leadQuerySchema = z.object({
  date: z.string().refine(isRealDay, "Use a date like 2026-12-03").optional(),
  status: z.enum(values(LEAD_STATUSES)).optional(),
  salesman: z
    .string()
    .max(60)
    .transform((v) => normalizeSalesman(v).key)
    .optional(),
});

/** Parses a stored `details` JSON value defensively (old rows, manual edits). */
export function readLeadDetails(value: unknown): LeadDetails {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as LeadDetails) : {};
}

/** Parses the stored interests JSON (unknown values dropped). */
export function readLeadInterests(value: unknown): LeadInterest[] {
  const known = new Set<string>(values(LEAD_INTERESTS));
  return Array.isArray(value)
    ? value.filter((v): v is LeadInterest => typeof v === "string" && known.has(v))
    : [];
}
