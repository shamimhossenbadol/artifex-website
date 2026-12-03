// Customer reviews, public side (ADR-104): cached reads of APPROVED reviews (tag "reviews") and
// the moderated submit path.
import { createHmac } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { serverEnv } from "@/lib/env";
import {
  HOME_REVIEWS,
  MAX_FEATURED_REVIEWS,
  PENDING_REVIEWS_PER_DAY,
  PRODUCT_PAGE_REVIEWS,
  REVIEWS_PER_IP_PER_DAY,
  REVIEWS_PER_PAGE,
  formatReviewDate,
  looksAutomated,
  reviewerInitials,
  summarizeRatings,
  type RatingSummary,
  type ReviewSubmitInput,
} from "@/lib/reviews";
import { dhakaStartOfDay, toDhakaDateInput } from "@/lib/validation/home";
import {
  approvedRatingGroups,
  countApprovedReviews,
  countCustomerReviewsSince,
  countReviewsFromIpSince,
  findApprovedReviews,
  findFeaturedReviews,
  findLatestTopReviews,
  findPublishedProductBySlug,
  findPublishedProductId,
  findReviewableProducts,
  insertReview,
  type PublicReviewRow,
} from "@/server/repositories/review.repo";
import { productHref } from "./catalog.service";

export type ReviewVM = {
  id: number;
  name: string;
  initials: string;
  rating: number;
  message: string;
  date: string;
  /** Dhaka day (YYYY-MM-DD), for JSON-LD datePublished. */
  isoDate: string;
  /** Linked only while the product is live. */
  product: { title: string; href: string } | null;
};

function toVM(row: PublicReviewRow): ReviewVM {
  const live = row.product && row.product.status === "PUBLISHED" && row.product.category.isActive;
  return {
    id: row.id,
    name: row.name,
    initials: reviewerInitials(row.name),
    rating: row.rating,
    message: row.message,
    date: formatReviewDate(row.createdAt),
    isoDate: toDhakaDateInput(row.createdAt),
    product:
      live && row.product
        ? { title: row.product.title, href: productHref(row.product.slug) }
        : null,
  };
}

// ---------- Cached loaders --------------------------------------------------------------------

export type HomeReviews = { reviews: ReviewVM[]; summary: RatingSummary };

async function loadHomeReviews(): Promise<HomeReviews> {
  "use cache";
  cacheTag("reviews", "home");
  cacheLife("hours");
  const [featured, groups] = await Promise.all([
    findFeaturedReviews(MAX_FEATURED_REVIEWS),
    approvedRatingGroups(),
  ]);
  const rows = featured.length > 0 ? featured : await findLatestTopReviews(HOME_REVIEWS);
  return { reviews: rows.map(toVM), summary: summarizeRatings(groups) };
}

export type ReviewListing = {
  reviews: ReviewVM[];
  summary: RatingSummary;
  page: number;
  pageCount: number;
  product: { title: string; slug: string; href: string } | null;
};

async function loadReviewListing(page: number, productSlug: string | null): Promise<ReviewListing> {
  "use cache";
  cacheTag("reviews", ...(productSlug ? [`product:${productSlug}`] : []));
  cacheLife("hours");
  const product = productSlug ? await findPublishedProductBySlug(productSlug) : null;
  const productId = product?.id;
  const [rows, total, groups] = await Promise.all([
    findApprovedReviews({ productId, skip: (page - 1) * REVIEWS_PER_PAGE, take: REVIEWS_PER_PAGE }),
    countApprovedReviews(productId),
    approvedRatingGroups(productId),
  ]);
  return {
    reviews: rows.map(toVM),
    summary: summarizeRatings(groups),
    page,
    pageCount: Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE)),
    product: product ? { ...product, href: productHref(product.slug) } : null,
  };
}

export type ProductReviews = { reviews: ReviewVM[]; summary: RatingSummary };

async function loadProductReviews(productId: number, slug: string): Promise<ProductReviews> {
  "use cache";
  cacheTag("reviews", `product:${slug}`);
  cacheLife("hours");
  const [rows, groups] = await Promise.all([
    findApprovedReviews({ productId, skip: 0, take: PRODUCT_PAGE_REVIEWS }),
    approvedRatingGroups(productId),
  ]);
  return { reviews: rows.map(toVM), summary: summarizeRatings(groups) };
}

export type ReviewProductGroup = {
  category: string;
  products: { id: number; title: string; slug: string }[];
};

async function loadReviewFormProducts(): Promise<ReviewProductGroup[]> {
  "use cache";
  cacheTag("products", "categories");
  cacheLife("hours");
  const groups: ReviewProductGroup[] = [];
  for (const p of await findReviewableProducts()) {
    const last = groups.at(-1);
    const item = { id: p.id, title: p.title, slug: p.slug };
    if (last && last.category === p.category.name) last.products.push(item);
    else groups.push({ category: p.category.name, products: [item] });
  }
  return groups;
}

// ---------- Public, request-time API -------------------------------------------------------------
// Each wrapper awaits connection() first (ADR-020): without it, "use cache" ran during next build
// against CI's empty test database and that empty result shipped in the bundle, so approved reviews
// didn't show on the homepage or product pages (only on /reviews, which is always dynamic). ADR-110.

const NO_REVIEWS = { reviews: [], summary: summarizeRatings([]) };

/** Never throws: a database error hides the section instead of breaking the homepage. */
export async function getHomeReviews(): Promise<HomeReviews> {
  await connection();
  try {
    return await loadHomeReviews();
  } catch (err) {
    console.error("[review.getHomeReviews]", err);
    return NO_REVIEWS;
  }
}

export async function listReviews(page: number, productSlug?: string): Promise<ReviewListing> {
  await connection();
  return loadReviewListing(page, productSlug ?? null);
}

/** Never throws: a database error hides the section instead of breaking the product page. */
export async function getProductReviews(productId: number, slug: string): Promise<ProductReviews> {
  await connection();
  try {
    return await loadProductReviews(productId, slug);
  } catch (err) {
    console.error("[review.getProductReviews]", err);
    return NO_REVIEWS;
  }
}

export async function getReviewFormProducts(): Promise<ReviewProductGroup[]> {
  await connection();
  return loadReviewFormProducts();
}

/** Daily-rotating, irreversible visitor key for rate limiting (no IPs stored). */
export function reviewIpHash(ip: string, now: Date, secret: string): string {
  return createHmac("sha256", secret)
    .update(`review|${toDhakaDateInput(now)}|${ip}`)
    .digest("hex")
    .slice(0, 16);
}

export type SubmitOutcome = { ok: true } | { ok: false; error: string };

/**
 * Stores a customer review as PENDING. Automated-looking submissions get the same "thank you"
 * without being stored, so bots learn nothing. Limits: 3 per visitor and 100 in total per day.
 */
export async function submitReview(
  input: ReviewSubmitInput,
  ip: string,
  now: Date = new Date(),
): Promise<SubmitOutcome> {
  if (looksAutomated(input)) return { ok: true };
  const dayStart = dhakaStartOfDay(toDhakaDateInput(now));
  const ipHash = reviewIpHash(ip, now, serverEnv().AUTH_SECRET);
  const [fromIp, today] = await Promise.all([
    countReviewsFromIpSince(ipHash, dayStart),
    countCustomerReviewsSince(dayStart),
  ]);
  if (fromIp >= REVIEWS_PER_IP_PER_DAY) {
    return { ok: false, error: "Thank you! You've already sent a few reviews today." };
  }
  if (today >= PENDING_REVIEWS_PER_DAY) {
    return { ok: false, error: "We can't take more reviews today. Please try again tomorrow." };
  }
  const productId = input.productId === null ? null : await findPublishedProductId(input.productId);
  await insertReview({
    name: input.name,
    productId,
    rating: input.rating,
    message: input.message,
    status: "PENDING",
    isFeatured: false,
    source: "customer",
    ipHash,
    approvedAt: null,
  });
  return { ok: true };
}
