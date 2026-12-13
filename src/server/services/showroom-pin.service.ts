// Showroom PIN (ADR-143): a second lock over the admin Showroom report (07 §3.10). requireAdmin()
// still runs first everywhere; this adds "and this browser entered the PIN in the last 8 hours".
// Checked in the data layer: the page, the CSV route and every showroom Server Action.
import { cookies, headers } from "next/headers";
import { serverEnv } from "@/lib/env";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/auth/password";
import { LOCKOUT_WINDOW_MINUTES, clientIp } from "@/lib/auth/rules";
import {
  PIN_LOCKED_ERROR,
  SHOWROOM_COOKIE,
  WRONG_PIN_ERROR,
  isPinLockedOut,
  pinAdminKey,
  pinIpKey,
  signUnlockToken,
  unlockCookieOptions,
  verifyUnlockToken,
  weakPinReason,
} from "@/lib/auth/showroom-pin";
import * as admins from "@/server/repositories/admin.repo";
import * as pins from "@/server/repositories/showroom-pin.repo";
import type { CurrentAdmin } from "./auth.service";

/** "unset": no PIN yet (set one in Settings); "locked": PIN needed; "open": unlocked here. */
export type ShowroomAccess = "unset" | "locked" | "open";

export type PinResult = { ok: true } | { ok: false; field?: string; error: string };

export async function getShowroomAccess(admin: CurrentAdmin): Promise<ShowroomAccess> {
  const state = await pins.findPinState();
  if (!state?.hash) return "unset";
  const token = (await cookies()).get(SHOWROOM_COOKIE)?.value;
  const claims = await verifyUnlockToken(token, serverEnv().AUTH_SECRET);
  if (!claims || claims.adminId !== admin.id || claims.pinVersion !== state.version) {
    return "locked";
  }
  // "Log out everywhere" and password changes bump sessionVersion: they lock the Showroom too.
  const row = await admins.findAdminById(admin.id);
  return row && row.sessionVersion === claims.sessionVersion ? "open" : "locked";
}

/** For Server Actions and the CSV route: true only when the Showroom is unlocked here. */
export async function hasShowroomAccess(admin: CurrentAdmin): Promise<boolean> {
  return (await getShowroomAccess(admin)) === "open";
}

export const SHOWROOM_LOCKED_ERROR = "The Showroom is locked. Enter the PIN to continue.";

async function setUnlockCookie(adminId: number, pinVersion: number): Promise<void> {
  const env = serverEnv();
  const row = await admins.findAdminById(adminId);
  if (!row) return;
  const token = await signUnlockToken(
    { adminId, sessionVersion: row.sessionVersion, pinVersion },
    env.AUTH_SECRET,
  );
  (await cookies()).set(SHOWROOM_COOKIE, token, unlockCookieOptions(env.NEXT_PUBLIC_SITE_URL));
}

export async function lockShowroom(): Promise<void> {
  (await cookies()).delete({ name: SHOWROOM_COOKIE, path: "/admin" });
}

/**
 * Checks a PIN with the same DB-backed brute-force limits as login (5 wrong per admin, 20 per IP,
 * 15 minutes). bcrypt runs even when no PIN is set, so timing reveals nothing.
 */
async function checkPin(
  admin: CurrentAdmin,
  pin: string,
): Promise<PinResult & { version?: number }> {
  const keys = [pinAdminKey(admin.id), pinIpKey(clientIp(await headers()))] as const;
  const since = new Date(Date.now() - LOCKOUT_WINDOW_MINUTES * 60_000);
  const [adminFailures, ipFailures] = await Promise.all([
    admins.countFailures(keys[0], since),
    admins.countFailures(keys[1], since),
  ]);
  if (isPinLockedOut({ admin: adminFailures, ip: ipFailures })) {
    return { ok: false, error: PIN_LOCKED_ERROR };
  }
  const state = await pins.findPinState();
  const valid = await verifyPassword(pin, state?.hash ?? DUMMY_HASH);
  if (!state?.hash || !valid) {
    await admins.recordAttempts([...keys], false);
    return { ok: false, error: WRONG_PIN_ERROR };
  }
  await Promise.all([admins.recordAttempts([keys[0]], true), admins.clearFailures(keys[0])]);
  return { ok: true, version: state.version };
}

export async function unlockShowroom(admin: CurrentAdmin, pin: string): Promise<PinResult> {
  const result = await checkPin(admin, pin);
  if (!result.ok) return { ok: false, field: "pin", error: result.error };
  await setUnlockCookie(admin.id, result.version!);
  return { ok: true };
}

/**
 * Sets the first PIN (needs the admin's own password) or changes it (needs the current PIN, so
 * another admin login can't take it over). Bumps the version: every other browser locks.
 */
export async function setShowroomPin(
  admin: CurrentAdmin,
  input: { currentPin: string | null; adminPassword: string | null; newPin: string },
): Promise<PinResult> {
  const weak = weakPinReason(input.newPin);
  if (weak) return { ok: false, field: "newPin", error: weak };

  const state = await pins.findPinState();
  if (!state) {
    return { ok: false, error: "Settings haven't been created yet. Save Settings once first." };
  }

  if (state.hash) {
    if (!input.currentPin) {
      return { ok: false, field: "currentPin", error: "Enter the current PIN." };
    }
    const check = await checkPin(admin, input.currentPin);
    if (!check.ok) return { ok: false, field: "currentPin", error: check.error };
    if (input.currentPin === input.newPin) {
      return { ok: false, field: "newPin", error: "Choose a PIN different from the current one." };
    }
  } else {
    const row = await admins.findAdminById(admin.id);
    if (
      !row ||
      !input.adminPassword ||
      !(await verifyPassword(input.adminPassword, row.passwordHash))
    ) {
      return { ok: false, field: "adminPassword", error: "Your password is incorrect." };
    }
  }

  const version = await pins.savePinHash(await hashPassword(input.newPin), state.hash);
  if (version === null) {
    return { ok: false, error: "The PIN was just changed elsewhere. Reload and try again." };
  }
  await setUnlockCookie(admin.id, version); // this browser stays unlocked
  return { ok: true };
}

/** For Settings: whether a PIN exists yet. */
export async function isShowroomPinSet(): Promise<boolean> {
  return Boolean((await pins.findPinState())?.hash);
}
