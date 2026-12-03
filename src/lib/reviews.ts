// Customer reviews (ADR-104): the public form, the admin form, and rating maths. Pure helpers.
import { z } from "zod";
import { dhakaStartOfDay } from "@/lib/validation/home";

export const REVIEW_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_MESSAGE_MIN = 10;
export const REVIEW_MESSAGE_MAX = 1000;
export const REVIEW_NAME_MAX = 60;
/** Reviews one visitor (IP hash) may send per Dhaka day. */
export const REVIEWS_PER_IP_PER_DAY = 3;
/** Pending reviews accepted per Dhaka day from everyone, so a flood can't bury the queue. */
export const PENDING_REVIEWS_PER_DAY = 100;
/** A human needs a few seconds to rate and write; faster submissions are dropped silently. */
export const MIN_FILL_MS = 3000;
export const MAX_FEATURED_REVIEWS = 12;
export const HOME_REVIEWS = 8;
export const REVIEWS_PER_PAGE = 12;
export const PRODUCT_PAGE_REVIEWS = 6;

/** Labels under the stars, chosen to sound warm (1 → 5). */
export const RATING_LABELS = [
  "Not great",
  "Could be better",
  "Good",
  "Loved it",
  "Absolutely perfect",
] as const;

/** Tap-to-add starters for the message box. */
export const REVIEW_PROMPTS = [
  { label: "Quality", text: "The quality and finish are excellent. " },
  { label: "Comfort", text: "It's so comfortable to use every day. " },
  { label: "Design", text: "The design looks beautiful in our home. " },
  { label: "Delivery", text: "Delivery and setup were smooth and on time. " },
  { label: "Service", text: "The team was friendly and helpful throughout. " },
] as const;

const name = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(2, "Add your name")
      .max(REVIEW_NAME_MAX, `Keep your name under ${REVIEW_NAME_MAX} characters`),
  );

const message = z
  .string()
  .transform((v) =>
    v
      .trim()
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n"),
  )
  .pipe(
    z
      .string()
      .min(REVIEW_MESSAGE_MIN, `Write at least ${REVIEW_MESSAGE_MIN} characters`)
      .max(REVIEW_MESSAGE_MAX, `Keep it under ${REVIEW_MESSAGE_MAX} characters`),
  );

const rating = z.coerce
  .number({ error: "Choose a star rating" })
  .int("Choose a star rating")
  .min(1, "Choose a star rating")
  .max(5, "Choose a star rating");

const productId = z
  .string()
  .optional()
  .transform((v) => (v ?? "").trim())
  .refine((v) => v === "" || /^\d{1,9}$/.test(v), "Choose a product from the list")
  .transform((v) => (v === "" ? null : Number(v)));

/** The public /review form. `website` is a honeypot; `elapsed` is ms since the form appeared. */
export const reviewSubmitSchema = z.object({
  name,
  productId,
  rating,
  message,
  website: z.string().optional(),
  elapsed: z.coerce.number().optional(),
});

export type ReviewSubmitInput = z.infer<typeof reviewSubmitSchema>;

/** True when the submission looks automated: honeypot filled or sent impossibly fast. */
export function looksAutomated(input: { website?: string; elapsed?: number }): boolean {
  if ((input.website ?? "").trim() !== "") return true;
  return (
    input.elapsed === undefined || !Number.isFinite(input.elapsed) || input.elapsed < MIN_FILL_MS
  );
}

/** The admin review form (add or edit). */
export const reviewAdminSchema = z.object({
  name,
  productId,
  rating,
  message,
  status: z.enum(REVIEW_STATUSES, { error: "Choose a status" }),
  isFeatured: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  // The date shown on the review (Dhaka day); blank → today.
  reviewDate: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine(
      (v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(dhakaStartOfDay(v).getTime())),
      "Use a valid date",
    ),
});

export type ReviewAdminInput = z.infer<typeof reviewAdminSchema>;

export const reviewIdSchema = z.coerce.number().int().positive();

export const reviewListQuerySchema = z.object({
  page: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  ),
  product: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(170)
      .optional()
      .catch(undefined),
  ),
});

export type RatingSummary = {
  count: number;
  /** One decimal, e.g. 4.8; 0 when there are no reviews. */
  average: number;
  /** Counts for 5, 4, 3, 2, 1 stars. */
  distribution: [number, number, number, number, number];
};

export function summarizeRatings(rows: { rating: number; count: number }[]): RatingSummary {
  const distribution: RatingSummary["distribution"] = [0, 0, 0, 0, 0];
  let count = 0;
  let sum = 0;
  for (const r of rows) {
    if (r.rating < 1 || r.rating > 5) continue;
    distribution[5 - r.rating] = (distribution[5 - r.rating] ?? 0) + r.count;
    count += r.count;
    sum += r.rating * r.count;
  }
  return { count, average: count > 0 ? Math.round((sum / count) * 10) / 10 : 0, distribution };
}

/** "12 Nov 2026" for review dates. */
export function formatReviewDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
}

/** First letters for the avatar circle: "Rahim Uddin" → "RU". */
export function reviewerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

/** /admin/reviews?status=pending&page=2: the tab (blank = all) and the page. */
export const adminReviewQuerySchema = z.object({
  status: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z.enum(["pending", "approved", "rejected"]).optional().catch(undefined),
  ),
  page: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  ),
});
