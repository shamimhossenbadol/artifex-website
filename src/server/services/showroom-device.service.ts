// Connecting salesmen's phones (ADR-116). The owner makes a one-time 6-digit code for a salesman
// in the admin; the salesman types it in the app once; the server answers with a long random
// token that the phone keeps and sends with every lead. Codes expire in 15 minutes and work once;
// wrong codes are limited across the whole showroom, so guessing one is hopeless. The phone's
// salesman is fixed by the token: nobody can log leads under another name.
import { createHash, randomBytes, randomInt } from "node:crypto";
import { connection } from "next/server";
import {
  countPairFailures,
  createPairCode,
  deactivateSalesman,
  deleteDevice,
  findDeviceByToken,
  findSalesmenWithPhones,
  pairWithCode,
  recordPairFailure,
  upsertSalesman,
  type SalesmanWithPhones,
} from "@/server/repositories/showroom-device.repo";

export type { SalesmanWithPhones };

export const PAIR_CODE_MINUTES = 15;
/** Wrong codes allowed in the window before connecting pauses (for everyone). */
export const PAIR_MAX_FAILURES = 10;
export const PAIR_WINDOW_MINUTES = 15;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** "Android phone", "iPhone", … from the browser, for the admin list. */
export function phoneLabel(userAgent: string | null): string {
  const ua = userAgent ?? "";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "Android phone" : "Android tablet";
  if (/Windows|Macintosh|Linux/i.test(ua)) return "Computer";
  return "Phone";
}

export async function getSalesmenWithPhones(): Promise<SalesmanWithPhones[]> {
  await connection();
  return findSalesmenWithPhones();
}

export async function addSalesman(name: string) {
  return upsertSalesman(name);
}

export async function removeSalesman(id: number) {
  return deactivateSalesman(id);
}

export async function removePhone(id: number) {
  return deleteDevice(id);
}

/** A fresh connect code for a salesman (shown once in the admin), or null if they're gone. */
export async function makePairCode(
  salesmanId: number,
  now: Date = new Date(),
): Promise<{ code: string; expiresAt: Date } | null> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const expiresAt = new Date(now.getTime() + PAIR_CODE_MINUTES * 60_000);
  return (await createPairCode(salesmanId, sha256(code), expiresAt)) ? { code, expiresAt } : null;
}

export type PairResult =
  { ok: true; token: string; salesman: string } | { ok: false; reason: "wrong" | "locked" };

/** Exchanges a connect code for the phone's token. */
export async function pairPhone(
  code: string,
  userAgent: string | null,
  now: Date = new Date(),
): Promise<PairResult> {
  const since = new Date(now.getTime() - PAIR_WINDOW_MINUTES * 60_000);
  if ((await countPairFailures(since)) >= PAIR_MAX_FAILURES) return { ok: false, reason: "locked" };
  const token = randomBytes(32).toString("base64url");
  const salesman = await pairWithCode(sha256(code), sha256(token), phoneLabel(userAgent), now);
  if (!salesman) {
    await recordPairFailure(now);
    return { ok: false, reason: "wrong" };
  }
  return { ok: true, token, salesman };
}

/** The salesman a phone's token belongs to, or null (unknown, removed, or salesman removed). */
export async function phoneSalesman(token: string, now: Date = new Date()) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return findDeviceByToken(sha256(token), now);
}
