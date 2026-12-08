// One-time review links and their coupons (ADR-125). Link tokens are stored only as SHA-256
// hashes. A link is claimed with a conditional update inside a transaction, so two submits of the
// same link can never both succeed, and a coupon is revealed the same way, so it works once.
import { db } from "@/lib/db";

export async function countInvitesFromDeviceSince(deviceId: number, since: Date): Promise<number> {
  return db.reviewInvite.count({ where: { deviceId, createdAt: { gte: since } } });
}

export async function insertInvite(data: {
  tokenHash: string;
  salesman: string;
  deviceId: number;
  expiresAt: Date;
}): Promise<void> {
  await db.reviewInvite.create({ data });
}

export type InviteState = {
  expiresAt: Date;
  usedAt: Date | null;
  coupon: { code: string; revealedAt: Date | null } | null;
};

export async function findInviteByHash(tokenHash: string): Promise<InviteState | null> {
  return db.reviewInvite.findUnique({
    where: { tokenHash },
    select: {
      expiresAt: true,
      usedAt: true,
      coupon: { select: { code: true, revealedAt: true } },
    },
  });
}

export async function couponCodeExists(code: string): Promise<boolean> {
  return (await db.reviewCoupon.count({ where: { code } })) > 0;
}

/**
 * Uses the link: stores the review as PENDING (source "invite") and, when `coupon` is given, the
 * coupon. Null when the link is unknown, expired or already used (nothing is written then).
 */
export async function claimInviteWithReview(
  tokenHash: string,
  now: Date,
  review: { name: string; productId: number | null; rating: number; message: string },
  coupon: { code: string; percent: number } | null,
): Promise<{ reviewId: number; code: string | null } | null> {
  return db.$transaction(async (tx) => {
    const claimed = await tx.reviewInvite.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return null;
    const invite = await tx.reviewInvite.findUniqueOrThrow({
      where: { tokenHash },
      select: { id: true },
    });
    const created = await tx.review.create({
      data: { ...review, status: "PENDING", isFeatured: false, source: "invite", ipHash: null },
      select: { id: true },
    });
    await tx.reviewInvite.update({ where: { id: invite.id }, data: { reviewId: created.id } });
    if (coupon) await tx.reviewCoupon.create({ data: { ...coupon, inviteId: invite.id } });
    return { reviewId: created.id, code: coupon?.code ?? null };
  });
}

// ---------- Admin ------------------------------------------------------------------------------

const COUPON_SELECT = {
  id: true,
  code: true,
  percent: true,
  createdAt: true,
  revealedAt: true,
  invite: {
    select: {
      salesman: true,
      review: { select: { id: true, name: true, rating: true } },
    },
  },
} as const;

type CouponRow = {
  id: number;
  code: string;
  percent: number;
  createdAt: Date;
  revealedAt: Date | null;
  invite: { salesman: string; review: { id: number; name: string; rating: number } | null };
};

export async function findCouponByCode(code: string): Promise<CouponRow | null> {
  return db.reviewCoupon.findUnique({ where: { code }, select: COUPON_SELECT });
}

export async function findRecentCoupons(take: number): Promise<CouponRow[]> {
  return db.reviewCoupon.findMany({ orderBy: { id: "desc" }, take, select: COUPON_SELECT });
}

export async function countCoupons(): Promise<{ total: number; revealed: number }> {
  const [total, revealed] = await Promise.all([
    db.reviewCoupon.count(),
    db.reviewCoupon.count({ where: { revealedAt: { not: null } } }),
  ]);
  return { total, revealed };
}

/** Marks the coupon revealed if it wasn't yet: true only for the one call that revealed it. */
export async function markCouponRevealed(code: string, now: Date): Promise<boolean> {
  const res = await db.reviewCoupon.updateMany({
    where: { code, revealedAt: null },
    data: { revealedAt: now },
  });
  return res.count === 1;
}

export async function findCouponsEnabled(): Promise<boolean> {
  const row = await db.siteSetting.findUnique({
    where: { id: 1 },
    select: { reviewCouponsEnabled: true },
  });
  return row?.reviewCouponsEnabled ?? true;
}

export async function saveCouponsEnabled(enabled: boolean): Promise<boolean> {
  const res = await db.siteSetting.updateMany({
    where: { id: 1 },
    data: { reviewCouponsEnabled: enabled },
  });
  return res.count === 1;
}
