// Showroom visitor leads (ADR-112, simplified by ADR-116; docs/features/showroom-leads.md). One
// lead is one customer who walked in, counted for the salesman who served them on that day. A
// lead is short: the salesman, a status, and the one question its status asks (what they came
// for, what they're waiting for, why the sale was lost). No amounts or dates. ADR-144: a Sold lead
// also records the customer's name and mobile number, and only Sold counts as a sale.
// The option lists live here and are served to the salesmen's app (GET /api/showroom/leads);
// one Zod schema validates both the app API and the admin form.
import { z } from "zod";
import { normalizeSalesman } from "@/lib/showroom";

/** Bumped whenever a list below changes, so the app knows to refresh its cached copy. */
export const LEAD_OPTIONS_VERSION = 5;

export const MAX_LEAD_BODY_BYTES = 8_192;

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

/**
 * Statuses that count as a sale (conversion). Only Sold (ADR-144): Advance paid is logged on its
 * own and isn't counted as a sale.
 */
export const WON_STATUSES: readonly LeadStatus[] = ["sold"];

/**
 * The questions a status asks (ADR-116). Sold asks for the customer (name, mobile, sold price and
 * any advance; ADR-144..146) and the products bought; Advance paid asks the amount paid and,
 * optionally, the invoice number (ADR-146).
 */
export type LeadQuestion = "customer" | "advance" | "interests" | "waitingFor" | "lostReason";
export const LEAD_STATUS_QUESTIONS: Record<LeadStatus, readonly LeadQuestion[]> = {
  sold: ["customer", "interests"],
  advance: ["advance"],
  hot: ["interests"],
  follow_up: ["waitingFor"],
  browsing: ["interests"],
  lost: ["lostReason", "interests"],
};
export const asks = (status: LeadStatus, question: LeadQuestion) =>
  LEAD_STATUS_QUESTIONS[status].includes(question);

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

/**
 * The products: what a Sold customer bought, or what others came for. ADR-146 widened the list.
 * Stored values never change, so old leads keep theirs ("lighting" is the Chandelier value).
 * Ordered so the chips fill 5 lines on a 360 px phone (Curtain Fabric Sofa Bed on the first;
 * ADR-147): keep that in mind before reordering.
 */
export const LEAD_INTERESTS = opts([
  { value: "curtain", label: "Curtain" },
  { value: "fabric", label: "Fabric" },
  { value: "sofa", label: "Sofa" },
  { value: "bed", label: "Bed" },
  { value: "cushion", label: "Cushion" },
  { value: "mattress", label: "Mattress" },
  { value: "wardrobe", label: "Wardrobe" },
  { value: "dining", label: "Dining" },
  { value: "chair", label: "Chair" },
  { value: "dressing_table", label: "Dressing table" },
  { value: "almira", label: "Almira" },
  { value: "side_table", label: "Side table" },
  { value: "lighting", label: "Chandelier" },
  { value: "center_table", label: "Center table" },
  { value: "other", label: "Other" },
]);
export type LeadInterest = (typeof LEAD_INTERESTS)[number]["value"];

export const WAITING_FOR = opts([
  { value: "family", label: "Family decision" },
  { value: "budget", label: "Salary / budget" },
  { value: "comparing", label: "Comparing shops" },
  { value: "measurement", label: "Home measurement" },
  { value: "other", label: "Other" },
]);

/** What the app's form is built from (GET /api/showroom/leads): the phone's salesman and the lists. */
export function leadOptions(salesman: string) {
  return {
    version: LEAD_OPTIONS_VERSION,
    salesman,
    statuses: LEAD_STATUSES.map((s) => ({ ...s, asks: LEAD_STATUS_QUESTIONS[s.value] })),
    interests: LEAD_INTERESTS,
    waitingFor: WAITING_FOR,
    lostReasons: LOST_REASONS,
  };
}

/** "label" for a stored value of any list, falling back to the value. */
export function optionLabel(list: readonly { value: string; label: string }[], value: string) {
  return list.find((o) => o.value === value)?.label ?? value;
}

// ---------- Validation ------------------------------------------------------------------------

const blank = (v: unknown) =>
  v === null || (typeof v === "string" && v.trim() === "") ? undefined : v;

/** A Bangladeshi mobile number: 01XXXXXXXXX (11 digits; operator digit 3–9). */
export const BD_MOBILE = /^01[3-9]\d{8}$/;

/** "+880 1712-345678", "8801712345678", "01712 345678" → "01712345678". */
export function normalizeMobile(value: string): string {
  return value.replace(/[\s\-.()]/g, "").replace(/^\+?88(?=01)/, "");
}

/** Highest sold price accepted (whole Taka), a guard against typos. */
export const MAX_SOLD_PRICE = 50_000_000;

/**
 * Advance paid's invoice number (ADR-146, digits only since ADR-147): optional, as written on the paper invoice,
 * not linked to the admin invoice maker.
 */
export const MAX_INVOICE_NUMBER = 20;

/** "৳ 45,000", "45 000", "Tk 45000" → "45000" (whole Taka; anything else is left to fail). */
export function normalizePrice(value: string): string {
  return value.replace(/৳|tk\.?|taka|[\s,]/gi, "");
}

/** The fields a lead is made of (create, or the merged result of an update). */
const leadFields = z.object({
  salesman: z
    .string({ error: "Pick or type the salesman's name" })
    .transform((v) => normalizeSalesman(v).salesman)
    .pipe(
      z
        .string()
        .min(1, "Pick or type the salesman's name")
        .max(60, "Keep names under 60 characters"),
    ),
  status: z.enum(values(LEAD_STATUSES), { error: "Pick a lead status" }),
  interests: z.preprocess(
    blank,
    z
      .array(z.enum(values(LEAD_INTERESTS), { error: "Pick what they came for from the list" }))
      .max(LEAD_INTERESTS.length)
      .transform((list) => [...new Set(list)])
      .optional(),
  ),
  waitingFor: z.preprocess(
    blank,
    z.enum(values(WAITING_FOR), { error: "Pick what they're waiting for" }).optional(),
  ),
  lostReason: z.preprocess(
    blank,
    z.enum(values(LOST_REASONS), { error: "Pick why the sale was lost" }).optional(),
  ),
  customerName: z.preprocess(
    blank,
    z
      .string({ error: "Type the customer's name" })
      .transform((v) => v.trim().replace(/\s+/g, " "))
      .pipe(z.string().max(80, "Keep the name under 80 characters"))
      .optional(),
  ),
  customerPhone: z.preprocess(
    blank,
    z
      .string({ error: "Type the customer's mobile number" })
      .transform(normalizeMobile)
      .pipe(z.string().regex(BD_MOBILE, "Type an 11-digit mobile number, like 01712345678"))
      .optional(),
  ),
  soldPrice: z.preprocess(
    (v) => (typeof v === "string" ? blank(normalizePrice(v)) : blank(v)),
    z.coerce
      .number({ error: "Type the amount in Taka, like 45000" })
      .int("Type the amount in whole Taka")
      .min(1, "Type the amount in Taka, like 45000")
      .max(MAX_SOLD_PRICE, "That amount looks too high")
      .optional(),
  ),
  advanceAmount: z.preprocess(
    (v) => (typeof v === "string" ? blank(normalizePrice(v)) : blank(v)),
    z.coerce
      .number({ error: "Type the advance in Taka, like 10000" })
      .int("Type the advance in whole Taka")
      .min(1, "Type the advance in Taka, like 10000")
      .max(MAX_SOLD_PRICE, "That advance looks too high")
      .optional(),
  ),
  invoiceNumber: z.preprocess(
    (v) => (typeof v === "string" ? blank(v.trim()) : blank(v)),
    z
      .string({ error: "Type the invoice number in digits" })
      .regex(/^\d+$/, "Invoice number: digits only")
      .max(MAX_INVOICE_NUMBER, "Keep the invoice number under 20 digits")
      .optional(),
  ),
});

/** A validated lead, ready to store: only the answers its status asks for are kept. */
export type LeadData = {
  salesman: string;
  status: LeadStatus;
  interests: LeadInterest[];
  waitingFor: string | null;
  lostReason: string | null;
  /** Sold only (ADR-144). */
  customerName: string | null;
  /** Sold only (ADR-144): 01XXXXXXXXX. */
  customerPhone: string | null;
  /** Sold only: the sale price, whole Taka. */
  soldPrice: number | null;
  /** Sold (optional, ≤ the sold price) or Advance paid (required): the advance paid, Taka. */
  advanceAmount: number | null;
  /** Advance paid only, optional free text (ADR-146). */
  invoiceNumber: string | null;
};

/**
 * The lead schema. The status's questions are required (Sold: the customer's name, mobile and
 * sold price, and the products bought, the advance optional; Advance paid: the amount, the
 * invoice number optional; Hot and Just browsing: what they came
 * for; Follow-up: what they're waiting for; Lost: the reason and what they came for); answers to
 * questions the status doesn't ask are dropped.
 */
export function leadSchema() {
  return leadFields
    .superRefine((lead, ctx) => {
      if (asks(lead.status, "customer") && !lead.customerName) {
        ctx.addIssue({
          code: "custom",
          message: "Type the customer's name",
          path: ["customerName"],
        });
      }
      if (asks(lead.status, "customer") && !lead.customerPhone) {
        ctx.addIssue({
          code: "custom",
          message: "Type the customer's mobile number",
          path: ["customerPhone"],
        });
      }
      if (asks(lead.status, "customer") && lead.soldPrice === undefined) {
        ctx.addIssue({
          code: "custom",
          message: "Type the amount in Taka, like 45000",
          path: ["soldPrice"],
        });
      }
      if (
        asks(lead.status, "customer") &&
        lead.advanceAmount !== undefined &&
        lead.soldPrice !== undefined &&
        lead.advanceAmount > lead.soldPrice
      ) {
        ctx.addIssue({
          code: "custom",
          message: "The advance can't be more than the amount",
          path: ["advanceAmount"],
        });
      }
      if (asks(lead.status, "advance") && lead.advanceAmount === undefined) {
        ctx.addIssue({
          code: "custom",
          message: "Type the advance in Taka, like 10000",
          path: ["advanceAmount"],
        });
      }
      if (asks(lead.status, "interests") && !lead.interests?.length) {
        ctx.addIssue({
          code: "custom",
          message:
            lead.status === "sold"
              ? "Pick at least one product they bought"
              : "Pick at least one thing they came for",
          path: ["interests"],
        });
      }
      if (asks(lead.status, "waitingFor") && !lead.waitingFor) {
        ctx.addIssue({
          code: "custom",
          message: "Pick what they're waiting for",
          path: ["waitingFor"],
        });
      }
      if (asks(lead.status, "lostReason") && !lead.lostReason) {
        ctx.addIssue({
          code: "custom",
          message: "Pick why the sale was lost",
          path: ["lostReason"],
        });
      }
    })
    .transform((lead): LeadData => ({
      salesman: lead.salesman,
      status: lead.status,
      interests: asks(lead.status, "interests") ? (lead.interests ?? []) : [],
      waitingFor: asks(lead.status, "waitingFor") ? (lead.waitingFor ?? null) : null,
      lostReason: asks(lead.status, "lostReason") ? (lead.lostReason ?? null) : null,
      customerName: asks(lead.status, "customer") ? (lead.customerName ?? null) : null,
      customerPhone: asks(lead.status, "customer") ? (lead.customerPhone ?? null) : null,
      soldPrice: asks(lead.status, "customer") ? (lead.soldPrice ?? null) : null,
      advanceAmount:
        asks(lead.status, "customer") || asks(lead.status, "advance")
          ? (lead.advanceAmount ?? null)
          : null,
      invoiceNumber: asks(lead.status, "advance") ? (lead.invoiceNumber ?? null) : null,
    }));
}

export type LeadIssue = { path: string; message: string };
export type LeadParse<T> = { ok: true; data: T } | { ok: false; issues: LeadIssue[] };

const issuesOf = (error: z.ZodError): LeadIssue[] =>
  error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));

/** Validates lead fields (admin form, PATCH merge result). */
export function parseLead(input: unknown): LeadParse<LeadData> {
  const parsed = leadSchema().safeParse(input);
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
 * returns the lead already saved). The server picks the day (today in Dhaka).
 */
export function parseLeadCreate(body: unknown): LeadParse<{ clientId: string; lead: LeadData }> {
  const envelope = createEnvelope.safeParse(body);
  if (!envelope.success) return { ok: false, issues: issuesOf(envelope.error) };
  const { clientId, date: _date, ...rest } = envelope.data;
  void _date;
  const lead = parseLead(rest);
  return lead.ok ? { ok: true, data: { clientId, lead: lead.data } } : lead;
}

/** "What they're waiting for", stored in the lead's `details` JSON (ADR-116). */
export function readWaitingFor(details: unknown): string | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  const d = details as { waitingFor?: unknown; followUp?: { waitingFor?: unknown } };
  // ADR-112 rows kept it under followUp.
  const value = d.waitingFor ?? d.followUp?.waitingFor;
  return typeof value === "string" ? value : null;
}

/** The advance (Taka) and invoice number stored in the lead's `details` JSON (ADR-146). */
export function readAdvanceDetails(details: unknown): {
  advanceAmount: number | null;
  invoiceNumber: string | null;
} {
  const d =
    details && typeof details === "object" && !Array.isArray(details)
      ? (details as { advance?: unknown; invoiceNumber?: unknown })
      : {};
  return {
    advanceAmount:
      typeof d.advance === "number" && Number.isInteger(d.advance) && d.advance > 0
        ? d.advance
        : null,
    invoiceNumber: typeof d.invoiceNumber === "string" ? d.invoiceNumber : null,
  };
}

/** Parses the stored interests JSON (unknown values dropped). */
export function readLeadInterests(value: unknown): LeadInterest[] {
  const known = new Set<string>(values(LEAD_INTERESTS));
  return Array.isArray(value)
    ? value.filter((v): v is LeadInterest => typeof v === "string" && known.has(v))
    : [];
}
