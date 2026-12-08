// One-time review links for the salesmen's app (ADR-125). POST, from a connected phone only
// (Bearer token, ADR-116): makes a link for the customer in front of the salesman and returns it
// with its QR code. No body. Never cached.
import type { NextRequest } from "next/server";
import { json, requirePhone } from "@/server/showroom-api";
import { createInvite } from "@/server/services/review-coupon.service";

export async function POST(request: NextRequest): Promise<Response> {
  const phone = await requirePhone(request);
  if (!phone.ok) return phone.response;
  try {
    const result = await createInvite(phone);
    if (!result.ok) {
      return json(429, { error: "This phone made too many review links today." });
    }
    return json(201, {
      url: result.url,
      expiresAt: result.expiresAt.toISOString(),
      couponsEnabled: result.couponsEnabled,
      qr: result.qr,
    });
  } catch (err) {
    console.error("[api.showroom.review-invites]", err);
    return json(500, { error: "The review link couldn't be made. Try again." });
  }
}
