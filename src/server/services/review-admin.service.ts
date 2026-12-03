// Review moderation (ADR-104): list, add, edit, approve/reject, feature, delete.
import { connection } from "next/server";
import { MAX_FEATURED_REVIEWS, type ReviewAdminInput, type ReviewStatus } from "@/lib/reviews";
import { dhakaStartOfDay, toDhakaDateInput } from "@/lib/validation/home";
import {
  countFeaturedReviews,
  countReviewsByStatus,
  findAdminReviews,
  findProductOptionsForReviews,
  findReviewForEdit,
  insertReview,
  removeReview,
  updateReview,
  type AdminReviewRow,
} from "@/server/repositories/review.repo";

export type { AdminReviewRow };
export const ADMIN_REVIEWS_PER_PAGE = 20;

export async function listAdminReviews(status: ReviewStatus | undefined, page: number) {
  await connection();
  const [{ rows, total }, counts] = await Promise.all([
    findAdminReviews({
      status,
      skip: (page - 1) * ADMIN_REVIEWS_PER_PAGE,
      take: ADMIN_REVIEWS_PER_PAGE,
    }),
    countReviewsByStatus(),
  ]);
  return {
    rows,
    counts,
    page,
    pageCount: Math.max(1, Math.ceil(total / ADMIN_REVIEWS_PER_PAGE)),
  };
}

export async function countPendingReviews(): Promise<number> {
  return (await countReviewsByStatus()).PENDING;
}

export async function getReviewForEdit(id: number): Promise<AdminReviewRow | null> {
  await connection();
  return findReviewForEdit(id);
}

/** All products (any status) for the admin's product picker, grouped by category. */
export async function getAdminReviewProducts() {
  const groups: { category: string; products: { id: number; title: string }[] }[] = [];
  for (const p of await findProductOptionsForReviews()) {
    const last = groups.at(-1);
    if (last && last.category === p.category.name) last.products.push({ id: p.id, title: p.title });
    else groups.push({ category: p.category.name, products: [{ id: p.id, title: p.title }] });
  }
  return groups;
}

export type ReviewSaveResult =
  { ok: true; slugs: string[]; id: number } | { ok: false; error: string; field?: string };

/** Noon in Dhaka on the chosen day, so the shown date never slips across midnight. */
function shownDate(day: string): Date | undefined {
  if (!day) return undefined;
  return new Date(dhakaStartOfDay(day).getTime() + 12 * 3600_000);
}

async function featureAllowed(input: ReviewAdminInput, exceptId?: number): Promise<string | null> {
  if (!input.isFeatured) return null;
  if (input.status !== "APPROVED") return "Only approved reviews can be featured.";
  if ((await countFeaturedReviews(exceptId)) >= MAX_FEATURED_REVIEWS) {
    return `Up to ${MAX_FEATURED_REVIEWS} reviews can be featured. Unfeature one first.`;
  }
  return null;
}

/** A review the owner received offline (WhatsApp, in the showroom). */
export async function createAdminReview(input: ReviewAdminInput): Promise<ReviewSaveResult> {
  const featureError = await featureAllowed(input);
  if (featureError) return { ok: false, error: featureError, field: "isFeatured" };
  const now = new Date();
  const { id, slug } = await insertReview({
    name: input.name,
    productId: input.productId,
    rating: input.rating,
    message: input.message,
    status: input.status,
    isFeatured: input.isFeatured,
    source: "admin",
    ipHash: null,
    approvedAt: input.status === "APPROVED" ? now : null,
    createdAt: shownDate(input.reviewDate) ?? now,
  });
  return { ok: true, id, slugs: slug ? [slug] : [] };
}

export async function updateAdminReview(
  id: number,
  input: ReviewAdminInput,
  previousStatus: ReviewStatus,
): Promise<ReviewSaveResult> {
  const featureError = await featureAllowed(input, id);
  if (featureError) return { ok: false, error: featureError, field: "isFeatured" };
  const created = shownDate(input.reviewDate);
  const slugs = await updateReview(id, {
    name: input.name,
    productId: input.productId,
    rating: input.rating,
    message: input.message,
    status: input.status,
    isFeatured: input.status === "APPROVED" && input.isFeatured,
    ...(input.status === "APPROVED" && previousStatus !== "APPROVED"
      ? { approvedAt: new Date() }
      : {}),
    ...(created ? { createdAt: created } : {}),
  });
  if (!slugs) return { ok: false, error: "That review no longer exists." };
  return { ok: true, id, slugs };
}

export async function setReviewStatus(id: number, status: ReviewStatus): Promise<string[] | null> {
  return updateReview(id, {
    status,
    ...(status === "APPROVED" ? { approvedAt: new Date() } : { isFeatured: false }),
  });
}

export async function setReviewFeatured(
  id: number,
  featured: boolean,
): Promise<{ ok: true; slugs: string[] } | { ok: false; error: string }> {
  const review = await findReviewForEdit(id);
  if (!review) return { ok: false, error: "That review no longer exists." };
  if (featured) {
    if (review.status !== "APPROVED") return { ok: false, error: "Approve the review first." };
    if ((await countFeaturedReviews(id)) >= MAX_FEATURED_REVIEWS) {
      return {
        ok: false,
        error: `Up to ${MAX_FEATURED_REVIEWS} reviews can be featured. Unfeature one first.`,
      };
    }
  }
  const slugs = await updateReview(id, { isFeatured: featured });
  return slugs ? { ok: true, slugs } : { ok: false, error: "That review no longer exists." };
}

export async function deleteAdminReview(id: number): Promise<string[] | null> {
  return removeReview(id);
}

/** "YYYY-MM-DD" of a review date in Dhaka, for the edit form. */
export function reviewDateInput(date: Date): string {
  return toDhakaDateInput(date);
}
