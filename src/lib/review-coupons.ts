// Review coupons (ADR-125): the odds, the code format and the link-token format. Pure helpers,
// shared by the server and the tests. The randomness is passed in so the odds can be tested; the
// server passes node:crypto's randomInt.

/** How long a salesman's review link works. */
export const INVITE_DAYS = 7;
/** Review links one phone may make per Dhaka day (a stolen phone can't mint coupons in bulk). */
export const INVITES_PER_PHONE_PER_DAY = 40;
/** Path of the one-time review page; short, so the QR code stays easy to scan. */
export const INVITE_PATH = "/review";
/** 16 random bytes as base64url: 22 characters, 128 bits. */
export const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** No 0/O, 1/I/L: easy to read out loud and type. */
export const COUPON_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const COUPON_PREFIX = "AFX";
export const COUPON_MAX_PERCENT = 10;

/**
 * The owner's odds: 80 % of customers win 1–3 %, 15 % win 3–5 %, 5 % win 5–10 % (whole percent,
 * every value in a tier equally likely). `roll` is a fair 0–99, `pick(min, max)` a fair integer
 * in [min, max].
 */
export const COUPON_TIERS = [
  { upTo: 80, min: 1, max: 3 },
  { upTo: 95, min: 3, max: 5 },
  { upTo: 100, min: 5, max: 10 },
] as const;

export function drawCouponPercent(roll: number, pick: (min: number, max: number) => number) {
  const tier = COUPON_TIERS.find((t) => roll < t.upTo) ?? COUPON_TIERS[2];
  return pick(tier.min, tier.max);
}

/** "AFX-7KQ2-M9TP" from 8 alphabet indexes (each 0–30). */
export function formatCouponCode(indexes: number[]): string {
  const chars = indexes.map((i) => COUPON_ALPHABET[i] ?? "");
  const body = chars.join("");
  if (body.length !== 8) throw new Error("A coupon code needs 8 characters");
  return `${COUPON_PREFIX}-${body.slice(0, 4)}-${body.slice(4)}`;
}

/**
 * What the owner typed, as a stored code, or null when it can't be one. Spaces, dashes, case and
 * the prefix are optional.
 */
export function normalizeCouponCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.startsWith(COUPON_PREFIX) && s.length === COUPON_PREFIX.length + 8) {
    s = s.slice(COUPON_PREFIX.length);
  }
  if (s.length !== 8) return null;
  if ([...s].some((c) => !COUPON_ALPHABET.includes(c))) return null;
  return `${COUPON_PREFIX}-${s.slice(0, 4)}-${s.slice(4)}`;
}
