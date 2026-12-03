// Shared plumbing for the showroom API routes (ADR-105): bearer-key check and JSON responses.
// The Android app is the only client; no cookies, no CORS, never cached.
import { createHash, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

const HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" };

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

const digest = (v: string) => createHash("sha256").update(v).digest();

/**
 * null when the request carries the right `Authorization: Bearer <SHOWROOM_API_KEY>`; otherwise
 * the response to send (503 when the key isn't configured, 401 when it's missing or wrong).
 * Hashing both sides first keeps the comparison constant-time whatever the lengths.
 */
export function checkShowroomKey(request: Request): Response | null {
  const key = serverEnv().SHOWROOM_API_KEY;
  if (!key) return json(503, { error: "The showroom API is not configured." });
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1] || !timingSafeEqual(digest(match[1]), digest(key))) {
    console.warn("[api.showroom] rejected request: missing or wrong key");
    return json(401, { error: "Missing or wrong API key." });
  }
  return null;
}
