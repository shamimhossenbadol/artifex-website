// Review coupons (ADR-125; docs/features/review-coupons.md). Only a connected salesman phone can
// make a review link, so only a customer the salesman served can earn a coupon:
//   phone (Bearer token) → createInvite → one-time link /review/<token> shown as a QR
//   customer → submitInvitedReview → link used up, review PENDING, coupon drawn (if switched on)
//   admin → revealCoupon → the discount shows once and the coupon is used.
// The generic /review page never gives a coupon.
import { createHash, randomBytes, randomInt } from "node:crypto";
import { connection } from "next/server";
import { serverEnv } from "@/lib/env";
import { qrSvgPath } from "@/lib/qr";
import {
  COUPON_ALPHABET,
  INVITE_DAYS,
  INVITE_PATH,
  INVITE_TOKEN_PATTERN,
  INVITES_PER_PHONE_PER_DAY,
  drawCouponPercent,
  formatCouponCode,
  normalizeCouponCode,
} from "@/lib/review-coupons";
import type { ReviewSubmitInput } from "@/lib/reviews";
import { dhakaToday } from "@/lib/showroom";
import { dhakaStartOfDay } from "@/lib/validation/home";
import { findPublishedProductId } from "@/server/repositories/review.repo";
import {
  claimInviteWithReview,
  countCoupons,
  countInvitesFromDeviceSince,
  couponCodeExists,
  findCouponByCode,
  findCouponsEnabled,
  findInviteByHash,
  findRecentCoupons,
  insertInvite,
  markCouponRevealed,
  saveCouponsEnabled,
} from "@/server/repositories/review-coupon.repo";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function inviteUrl(token: string): string {
  return `${serverEnv().NEXT_PUBLIC_SITE_URL}${INVITE_PATH}/${token}`;
}

export type InviteResult =
  | {
      ok: true;
      url: string;
      expiresAt: Date;
      couponsEnabled: boolean;
      qr: { size: number; path: string };
    }
  | { ok: false; reason: "limit" };

/** A new one-time review link for the phone's salesman, with its QR code. */
export async function createInvite(
  phone: { salesman: string; deviceId: number },
  now: Date = new Date(),
): Promise<InviteResult> {
  const since = dhakaStartOfDay(dhakaToday(now));
  if ((await countInvitesFromDeviceSince(phone.deviceId, since)) >= INVITES_PER_PHONE_PER_DAY) {
    return { ok: false, reason: "limit" };
  }
  const token = randomBytes(16).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 86_400_000);
  await insertInvite({
    tokenHash: sha256(token),
    salesman: phone.salesman,
    deviceId: phone.deviceId,
    expiresAt,
  });
  const url = inviteUrl(token);
  return {
    ok: true,
    url,
    expiresAt,
    couponsEnabled: await findCouponsEnabled(),
    qr: qrSvgPath(url),
  };
}

export type InviteView =
  | { state: "open"; couponsEnabled: boolean }
  | { state: "done"; code: string | null }
  | { state: "invalid" };

/**
 * What the one-time page shows: the form while the link is open; after it was used, the coupon
 * again (so a customer who closed the page can still copy it) unless it was already revealed.
 */
export async function getInviteView(token: string, now: Date = new Date()): Promise<InviteView> {
  await connection();
  if (!INVITE_TOKEN_PATTERN.test(token)) return { state: "invalid" };
  const invite = await findInviteByHash(sha256(token));
  if (!invite) return { state: "invalid" };
  if (invite.usedAt) {
    const coupon = invite.coupon && !invite.coupon.revealedAt ? invite.coupon.code : null;
    return { state: "done", code: coupon };
  }
  if (invite.expiresAt <= now) return { state: "invalid" };
  return { state: "open", couponsEnabled: await findCouponsEnabled() };
}

async function newCouponCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = formatCouponCode(
      Array.from({ length: 8 }, () => randomInt(0, COUPON_ALPHABET.length)),
    );
    if (!(await couponCodeExists(code))) return code;
  }
  throw new Error("Couldn't find a free coupon code");
}

export type InvitedSubmitOutcome = { ok: true; code: string | null } | { ok: false; error: string };

/** Stores the review (PENDING) and uses up the link; draws the coupon when coupons are on. */
export async function submitInvitedReview(
  token: string,
  input: ReviewSubmitInput,
  now: Date = new Date(),
): Promise<InvitedSubmitOutcome> {
  const expired = {
    ok: false as const,
    error: "This review link has expired or was already used. Ask our team for a new one.",
  };
  if (!INVITE_TOKEN_PATTERN.test(token)) return expired;
  const [productId, enabled] = await Promise.all([
    input.productId === null ? null : findPublishedProductId(input.productId),
    findCouponsEnabled(),
  ]);
  const coupon = enabled
    ? {
        code: await newCouponCode(),
        percent: drawCouponPercent(randomInt(0, 100), (min, max) => randomInt(min, max + 1)),
      }
    : null;
  const result = await claimInviteWithReview(
    sha256(token),
    now,
    { name: input.name, productId, rating: input.rating, message: input.message },
    coupon,
  );
  return result ? { ok: true, code: result.code } : expired;
}

// ---------- Admin ------------------------------------------------------------------------------

export type CouponVM = {
  id: number;
  code: string;
  /** Null until revealed: the admin list never shows a discount that hasn't been used. */
  percent: number | null;
  createdAt: Date;
  revealedAt: Date | null;
  salesman: string;
  review: { id: number; name: string; rating: number } | null;
};

function toVM(row: NonNullable<Awaited<ReturnType<typeof findCouponByCode>>>): CouponVM {
  return {
    id: row.id,
    code: row.code,
    percent: row.revealedAt ? row.percent : null,
    createdAt: row.createdAt,
    revealedAt: row.revealedAt,
    salesman: row.invite.salesman,
    review: row.invite.review,
  };
}

export type CouponsPage = {
  enabled: boolean;
  counts: { total: number; revealed: number };
  recent: CouponVM[];
  /** The searched code: "invalid" when it can't be a code, null when none matches. */
  found: CouponVM | null | "invalid" | undefined;
};

export async function getCouponsPage(search: string | undefined): Promise<CouponsPage> {
  await connection();
  const code = search ? normalizeCouponCode(search) : undefined;
  const [enabled, counts, recent, row] = await Promise.all([
    findCouponsEnabled(),
    countCoupons(),
    findRecentCoupons(20),
    code ? findCouponByCode(code) : null,
  ]);
  return {
    enabled,
    counts,
    recent: recent.map(toVM),
    found: search === undefined ? undefined : code === null ? "invalid" : row ? toVM(row) : null,
  };
}

export type RevealOutcome =
  { ok: true; code: string; percent: number } | { ok: false; error: string };

/** Shows the discount once: the call that reveals it gets the percent; the coupon is then used. */
export async function revealCoupon(input: string, now: Date = new Date()): Promise<RevealOutcome> {
  const code = normalizeCouponCode(input);
  if (!code) return { ok: false, error: "That isn't a coupon code." };
  const row = await findCouponByCode(code);
  if (!row) return { ok: false, error: "No coupon with that code." };
  if (!(await markCouponRevealed(code, now))) {
    return { ok: false, error: "This coupon was already used. It can't be revealed again." };
  }
  return { ok: true, code, percent: row.percent };
}

export async function setCouponsEnabled(enabled: boolean): Promise<boolean> {
  return saveCouponsEnabled(enabled);
}
