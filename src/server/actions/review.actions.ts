"use server";
// Customer reviews (ADR-104). submitReviewAction is the site's one public mutation: it never
// calls requireAdmin, stores the review as PENDING and changes nothing public. Every admin action
// is requireAdmin → Zod → service → revalidate.
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { invalid, type ActionResult } from "@/lib/action-result";
import { clientIp } from "@/lib/auth/rules";
import {
  REVIEW_STATUSES,
  reviewAdminSchema,
  reviewIdSchema,
  reviewSubmitSchema,
} from "@/lib/reviews";
import { z } from "zod";
import { requireAdmin } from "@/server/services/auth.service";
import {
  createAdminReview,
  deleteAdminReview,
  getReviewForEdit,
  setReviewFeatured,
  setReviewStatus,
  updateAdminReview,
} from "@/server/services/review-admin.service";
import { submitReview } from "@/server/services/review.service";

/** Approved reviews show on the homepage, /reviews and product pages. */
function revalidateReviews(slugs: string[] = []): void {
  updateTag("reviews");
  updateTag("home");
  for (const slug of new Set(slugs)) updateTag(`product:${slug}`);
}

export async function submitReviewAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = reviewSubmitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  try {
    const result = await submitReview(parsed.data, clientIp(await headers()));
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  } catch (err) {
    console.error("[review.submit]", err);
    return { ok: false, error: "Your review couldn't be sent. Please try again." };
  }
}

// ---------- Admin ------------------------------------------------------------------------------

function fieldsOf(formData: FormData): Record<string, FormDataEntryValue> {
  const fields = Object.fromEntries(formData);
  delete fields.id;
  return fields;
}

export async function createReviewAction(
  _prev: ActionResult<{ id: number }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  const parsed = reviewAdminSchema.safeParse(fieldsOf(formData));
  if (!parsed.success) return invalid(parsed.error);
  const result = await createAdminReview(parsed.data);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      fieldErrors: result.field ? { [result.field]: [result.error] } : undefined,
    };
  }
  revalidateReviews(result.slugs);
  return { ok: true, data: { id: result.id }, message: "Review added." };
}

export async function updateReviewAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  const id = reviewIdSchema.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, error: "Unknown review." };
  const parsed = reviewAdminSchema.safeParse(fieldsOf(formData));
  if (!parsed.success) return invalid(parsed.error);
  const existing = await getReviewForEdit(id.data);
  if (!existing) return { ok: false, error: "That review no longer exists." };
  const result = await updateAdminReview(id.data, parsed.data, existing.status);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      fieldErrors: result.field ? { [result.field]: [result.error] } : undefined,
    };
  }
  revalidateReviews(result.slugs);
  return { ok: true, message: "Review saved." };
}

const statusSchema = z.enum(REVIEW_STATUSES);

export async function setReviewStatusAction(id: number, status: string): Promise<ActionResult> {
  await requireAdmin();
  const parsedId = reviewIdSchema.safeParse(id);
  const parsedStatus = statusSchema.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) return { ok: false, error: "Unknown review." };
  const slugs = await setReviewStatus(parsedId.data, parsedStatus.data);
  if (!slugs) return { ok: false, error: "That review no longer exists." };
  revalidateReviews(slugs);
  return {
    ok: true,
    message:
      parsedStatus.data === "APPROVED"
        ? "Review approved. It's on the website now."
        : parsedStatus.data === "REJECTED"
          ? "Review rejected."
          : "Review moved back to pending.",
  };
}

export async function setReviewFeaturedAction(
  id: number,
  featured: boolean,
): Promise<ActionResult> {
  await requireAdmin();
  const parsedId = reviewIdSchema.safeParse(id);
  if (!parsedId.success || typeof featured !== "boolean") {
    return { ok: false, error: "Unknown review." };
  }
  const result = await setReviewFeatured(parsedId.data, featured);
  if (!result.ok) return result;
  revalidateReviews(result.slugs);
  return {
    ok: true,
    message: featured ? "Featured on the homepage." : "Removed from the homepage.",
  };
}

export async function deleteReviewAction(id: number): Promise<ActionResult> {
  await requireAdmin();
  const parsedId = reviewIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "Unknown review." };
  const slugs = await deleteAdminReview(parsedId.data);
  if (!slugs) return { ok: false, error: "That review no longer exists." };
  revalidateReviews(slugs);
  return { ok: true, message: "Review deleted." };
}
