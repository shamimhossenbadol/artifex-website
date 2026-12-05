// POST /api/showroom/pair (ADR-116): a salesman's phone exchanges the one-time 6-digit code from
// the admin for its own token. Wrong codes count towards a showroom-wide limit (429 when hit).
import type { NextRequest } from "next/server";
import { z } from "zod";
import { json, readJsonBody } from "@/server/showroom-api";
import { PAIR_WINDOW_MINUTES, pairPhone } from "@/server/services/showroom-device.service";

const bodySchema = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "The code is 6 digits")),
});

export async function POST(request: NextRequest): Promise<Response> {
  const read = await readJsonBody(request, 512);
  if (!read.ok) return read.response;
  const parsed = bodySchema.safeParse(read.body);
  if (!parsed.success) return json(400, { error: "Type the 6-digit code." });
  try {
    const result = await pairPhone(parsed.data.code, request.headers.get("user-agent"));
    if (result.ok) return json(200, { token: result.token, salesman: result.salesman });
    if (result.reason === "locked") {
      return json(429, {
        error: `Too many wrong codes. Wait ${PAIR_WINDOW_MINUTES} minutes and try again.`,
      });
    }
    return json(400, { error: "That code is wrong or has expired. Ask the owner for a new one." });
  } catch (err) {
    console.error("[api.showroom.pair]", err);
    return json(500, { error: "Couldn't connect. Try again." });
  }
}
