// Showroom visitor leads (ADR-112, simplified by ADR-116; docs/features/showroom-leads.md). One
// lead is one customer who walked in, counted for the salesman who served them on that day. A
// lead is short: the salesman, a status, and the one question its status asks (what they came
// for, what they're waiting for, why the sale was lost). No customer details, amounts or dates.
// The option lists live here and are served to the salesmen's app (GET /api/showroom/leads);
// one Zod schema validates both the app API and the admin form.
import { z } from "zod";
import { normalizeSalesman } from "@/lib/showroom";

/** Bumped whenever a list below changes, so the app knows to refresh its cached copy. */
export const LEAD_OPTIONS_VERSION = 2;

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

/** Statuses that count as a sale (conversion). */
export const WON_STATUSES: readonly LeadStatus[] = ["sold", "advance"];

/** The questions a status asks (ADR-116). Sold and Advance paid ask nothing more. */
export type LeadQuestion = "interests" | "waitingFor" | "lostReason";
export const LEAD_STATUS_QUESTIONS: Record<LeadStatus, readonly LeadQuestion[]> = {
  sold: [],
  advance: [],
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

/** "Came for". */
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
});

/** A validated lead, ready to store: only the answers its status asks for are kept. */
export type LeadData = {
  salesman: string;
  status: LeadStatus;
  interests: LeadInterest[];
  waitingFor: string | null;
  lostReason: string | null;
};

/**
 * The lead schema. The status's questions are required (Hot and Just browsing: what they came
 * for; Follow-up: what they're waiting for; Lost: the reason and what they came for); answers to
 * questions the status doesn't ask are dropped.
 */
export function leadSchema() {
  return leadFields
    .superRefine((lead, ctx) => {
      if (asks(lead.status, "interests") && !lead.interests?.length) {
        ctx.addIssue({
          code: "custom",
          message: "Pick at least one thing they came for",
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

/** Parses the stored interests JSON (unknown values dropped). */
export function readLeadInterests(value: unknown): LeadInterest[] {
  const known = new Set<string>(values(LEAD_INTERESTS));
  return Array.isArray(value)
    ? value.filter((v): v is LeadInterest => typeof v === "string" && known.has(v))
    : [];
}
