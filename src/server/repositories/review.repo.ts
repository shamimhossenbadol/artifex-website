// Customer reviews (ADR-104). Public reads only ever return APPROVED rows.
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { ReviewStatus } from "@/lib/reviews";

const PUBLIC_SELECT = {
  id: true,
  name: true,
  rating: true,
  message: true,
  createdAt: true,
  product: {
    select: { title: true, slug: true, status: true, category: { select: { isActive: true } } },
  },
} satisfies Prisma.ReviewSelect;

export type PublicReviewRow = Prisma.ReviewGetPayload<{ select: typeof PUBLIC_SELECT }>;

const approved = (productId?: number): Prisma.ReviewWhereInput => ({
  status: "APPROVED",
  ...(productId !== undefined ? { productId } : {}),
});

export async function findApprovedReviews(opts: {
  productId?: number;
  skip: number;
  take: number;
}): Promise<PublicReviewRow[]> {
  return db.review.findMany({
    where: approved(opts.productId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: opts.skip,
    take: opts.take,
    select: PUBLIC_SELECT,
  });
}

export async function countApprovedReviews(productId?: number): Promise<number> {
  return db.review.count({ where: approved(productId) });
}

export async function approvedRatingGroups(
  productId?: number,
): Promise<{ rating: number; count: number }[]> {
  const rows = await db.review.groupBy({
    by: ["rating"],
    where: approved(productId),
    _count: { _all: true },
  });
  return rows.map((r) => ({ rating: r.rating, count: r._count._all }));
}

/** Homepage carousel: featured reviews, newest approval first. */
export async function findFeaturedReviews(take: number): Promise<PublicReviewRow[]> {
  return db.review.findMany({
    where: { status: "APPROVED", isFeatured: true },
    orderBy: [{ approvedAt: "desc" }, { id: "desc" }],
    take,
    select: PUBLIC_SELECT,
  });
}

/** Fallback when nothing is featured: the latest 4–5 star reviews. */
export async function findLatestTopReviews(take: number): Promise<PublicReviewRow[]> {
  return db.review.findMany({
    where: { status: "APPROVED", rating: { gte: 4 } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: PUBLIC_SELECT,
  });
}

/** Products a customer can pick on /review: published, in active categories. */
export async function findReviewableProducts(): Promise<
  { id: number; title: string; slug: string; category: { name: string } }[]
> {
  return db.product.findMany({
    where: { status: "PUBLISHED", category: { isActive: true } },
    orderBy: [{ category: { sortOrder: "asc" } }, { category: { name: "asc" } }, { title: "asc" }],
    select: { id: true, title: true, slug: true, category: { select: { name: true } } },
  });
}

export async function findPublishedProductId(id: number): Promise<number | null> {
  const row = await db.product.findFirst({
    where: { id, status: "PUBLISHED", category: { isActive: true } },
    select: { id: true },
  });
  return row?.id ?? null;
}

export async function findPublishedProductBySlug(
  slug: string,
): Promise<{ id: number; title: string; slug: string } | null> {
  return db.product.findFirst({
    where: { slug, status: "PUBLISHED", category: { isActive: true } },
    select: { id: true, title: true, slug: true },
  });
}

export async function countReviewsFromIpSince(ipHash: string, since: Date): Promise<number> {
  return db.review.count({ where: { ipHash, createdAt: { gte: since } } });
}

export async function countCustomerReviewsSince(since: Date): Promise<number> {
  return db.review.count({ where: { source: "customer", createdAt: { gte: since } } });
}

export async function insertReview(data: {
  name: string;
  productId: number | null;
  rating: number;
  message: string;
  status: ReviewStatus;
  isFeatured: boolean;
  source: "customer" | "admin";
  ipHash: string | null;
  approvedAt: Date | null;
  createdAt?: Date;
}): Promise<{ id: number; slug: string | null }> {
  const row = await db.review.create({
    data,
    select: { id: true, product: { select: { slug: true } } },
  });
  return { id: row.id, slug: row.product?.slug ?? null };
}

// ---------- Admin ------------------------------------------------------------------------------

const ADMIN_SELECT = {
  id: true,
  name: true,
  rating: true,
  message: true,
  status: true,
  isFeatured: true,
  source: true,
  createdAt: true,
  productId: true,
  product: { select: { title: true, slug: true } },
} satisfies Prisma.ReviewSelect;

export type AdminReviewRow = Prisma.ReviewGetPayload<{ select: typeof ADMIN_SELECT }>;

export async function findAdminReviews(opts: {
  status?: ReviewStatus;
  skip: number;
  take: number;
}): Promise<{ rows: AdminReviewRow[]; total: number }> {
  const where: Prisma.ReviewWhereInput = opts.status ? { status: opts.status } : {};
  const [rows, total] = await Promise.all([
    db.review.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: opts.skip,
      take: opts.take,
      select: ADMIN_SELECT,
    }),
    db.review.count({ where }),
  ]);
  return { rows, total };
}

export async function countReviewsByStatus(): Promise<Record<ReviewStatus, number>> {
  const rows = await db.review.groupBy({ by: ["status"], _count: { _all: true } });
  const counts: Record<ReviewStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
  for (const r of rows) counts[r.status] = r._count._all;
  return counts;
}

export async function findReviewForEdit(id: number): Promise<AdminReviewRow | null> {
  return db.review.findUnique({ where: { id }, select: ADMIN_SELECT });
}

export async function countFeaturedReviews(exceptId?: number): Promise<number> {
  return db.review.count({
    where: { status: "APPROVED", isFeatured: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
}

/** Updates a review and returns the product slugs touched (old and new), for revalidation. */
export async function updateReview(
  id: number,
  data: Prisma.ReviewUncheckedUpdateInput,
): Promise<string[] | null> {
  const before = await db.review.findUnique({
    where: { id },
    select: { product: { select: { slug: true } } },
  });
  if (!before) return null;
  const after = await db.review.update({
    where: { id },
    data,
    select: { product: { select: { slug: true } } },
  });
  return [before.product?.slug, after.product?.slug].filter((s): s is string => Boolean(s));
}

export async function removeReview(id: number): Promise<string[] | null> {
  const row = await db.review.findUnique({
    where: { id },
    select: { product: { select: { slug: true } } },
  });
  if (!row) return null;
  await db.review.delete({ where: { id } });
  return row.product ? [row.product.slug] : [];
}

export async function findProductOptionsForReviews(): Promise<
  { id: number; title: string; category: { name: string } }[]
> {
  return db.product.findMany({
    orderBy: [{ category: { sortOrder: "asc" } }, { category: { name: "asc" } }, { title: "asc" }],
    select: { id: true, title: true, category: { select: { name: true } } },
  });
}
