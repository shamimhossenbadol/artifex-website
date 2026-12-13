// Showroom PIN (ADR-143): a second lock over the admin Showroom report. Pure rules and the signed
// unlock token; no Next.js or database imports, so they are unit-testable.
//
// The unlock cookie is a short HS256 JWT (audience "showroom", signed with AUTH_SECRET) carrying
// the admin id, their sessionVersion and the PIN version. It is a browser-session cookie (no
// Max-Age, so closing the browser locks it) and also expires after 8 hours. Changing the PIN or
// "Log out everywhere" invalidates every unlock.
import { SignJWT, jwtVerify } from "jose";

export const SHOWROOM_COOKIE = "af_showroom";
export const SHOWROOM_UNLOCK_SECONDS = 8 * 60 * 60;
const AUDIENCE = "showroom";

/** Wrong PINs allowed per admin, and per IP, within the login lockout window (15 minutes). */
export const MAX_PIN_FAILURES_PER_ADMIN = 5;
export const MAX_PIN_FAILURES_PER_IP = 20;

export const PIN_LOCKED_ERROR = "Too many wrong PINs. Please try again in 15 minutes.";
export const WRONG_PIN_ERROR = "That PIN is incorrect.";

export function pinAdminKey(adminId: number): string {
  return `showroom:admin:${adminId}`;
}

export function pinIpKey(ip: string): string {
  return `showroom:ip:${ip}`.slice(0, 160);
}

export function isPinLockedOut(failures: { admin: number; ip: number }): boolean {
  return failures.admin >= MAX_PIN_FAILURES_PER_ADMIN || failures.ip >= MAX_PIN_FAILURES_PER_IP;
}

/** Exactly six digits. */
export function isPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

/** Rejects PINs anyone would try first: one repeated digit, or a straight run (123456, 987654). */
export function weakPinReason(pin: string): string | null {
  if (!isPinFormat(pin)) return "The PIN must be exactly 6 digits.";
  if (/^(\d)\1{5}$/.test(pin)) return "Don't use the same digit six times.";
  const digits = [...pin].map(Number);
  const steps = new Set(digits.slice(1).map((d, i) => d - digits[i]!));
  if (steps.size === 1 && (steps.has(1) || steps.has(-1))) {
    return "Don't use a run of digits like 123456.";
  }
  return null;
}

export type UnlockClaims = { adminId: number; sessionVersion: number; pinVersion: number };

function key(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signUnlockToken(
  claims: UnlockClaims,
  secret: string,
  now = Math.floor(Date.now() / 1000),
): Promise<string> {
  return new SignJWT({ sv: claims.sessionVersion, pv: claims.pinVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(claims.adminId))
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + SHOWROOM_UNLOCK_SECONDS)
    .sign(key(secret));
}

/** The claims, or null for a missing, tampered, expired or non-showroom token. */
export async function verifyUnlockToken(
  token: string | undefined,
  secret: string,
): Promise<UnlockClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ["HS256"],
      audience: AUDIENCE,
    });
    const adminId = Number(payload.sub);
    if (!Number.isInteger(adminId) || adminId < 1) return null;
    if (typeof payload.sv !== "number" || typeof payload.pv !== "number") return null;
    return { adminId, sessionVersion: payload.sv, pinVersion: payload.pv };
  } catch {
    return null;
  }
}

/** HttpOnly, SameSite=Strict, admin paths only, and no Max-Age: it ends with the browser. */
export function unlockCookieOptions(siteUrl: string) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: siteUrl.startsWith("https://"),
    path: "/admin",
  };
}
