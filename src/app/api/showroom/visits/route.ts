// Showroom visitors for the Android app (ADR-105, docs/features/showroom-visitors-api.md).
// POST: create or update today's counts per salesman. GET: one day's list and total.
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import {
  MAX_SHOWROOM_BODY_BYTES,
  dhakaToday,
  showroomDaySchema,
  showroomApiSchema,
} from "@/lib/showroom";
import { checkShowroomKey, json } from "@/server/showroom-api";
import { getShowroomDay, saveShowroomDay } from "@/server/services/showroom.service";

export async function POST(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_SHOWROOM_BODY_BYTES) return json(413, { error: "The request is too large." });
  const text = await request.text();
  if (text.length > MAX_SHOWROOM_BODY_BYTES)
    return json(413, { error: "The request is too large." });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: "The body must be JSON." });
  }
  // The server picks the day (today in Dhaka); the app sends counts only.
  const parsed = showroomApiSchema().safeParse(body);
  if (!parsed.success) {
    return json(400, {
      error: "Some values are not valid.",
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  try {
    const day = await saveShowroomDay(parsed.data, "app");
    revalidatePath("/admin/showroom");
    return json(200, day);
  } catch (err) {
    console.error("[api.showroom.visits]", err);
    return json(500, { error: "The counts couldn't be saved. Try again." });
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const date = request.nextUrl.searchParams.get("date") ?? dhakaToday();
  const parsed = showroomDaySchema().safeParse(date);
  if (!parsed.success) {
    return json(400, { error: parsed.error.issues[0]?.message ?? "Use a date like 2026-12-03." });
  }
  const { updatedAt, ...day } = await getShowroomDay(parsed.data);
  return json(200, { ...day, updatedAt: updatedAt?.toISOString() ?? null });
}
