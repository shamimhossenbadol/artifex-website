// Shared plumbing for the salesmen's app API (ADR-105, ADR-116): the phone check and JSON
// responses. The lead app is the only client; no cookies, no CORS, never cached.
import { phoneSalesman } from "@/server/services/showroom-device.service";

const HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/json" };

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

/**
 * The connected phone sending `Authorization: Bearer <token>` (ADR-116), or the 401 to send when
 * the token is missing, unknown or removed in the admin.
 */
export async function requirePhone(
  request: Request,
): Promise<{ ok: true; salesman: string; deviceId: number } | { ok: false; response: Response }> {
  const match = /^Bearer\s+(\S+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  const phone = match?.[1] ? await phoneSalesman(match[1]) : null;
  if (!phone) {
    return {
      ok: false,
      response: json(401, { error: "This phone isn't connected. Ask the owner for a code." }),
    };
  }
  return { ok: true, salesman: phone.salesman, deviceId: phone.id };
}

/** Reads a JSON body of at most `limit` bytes: the parsed value, or the response to send. */
export async function readJsonBody(
  request: Request,
  limit: number,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const tooLarge = () => ({
    ok: false as const,
    response: json(413, { error: "The request is too large." }),
  });
  if (Number(request.headers.get("content-length") ?? 0) > limit) return tooLarge();
  const text = await request.text();
  if (text.length > limit) return tooLarge();
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, response: json(400, { error: "The body must be JSON." }) };
  }
}
