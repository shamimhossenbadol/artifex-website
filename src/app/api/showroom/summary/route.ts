// GET /api/showroom/summary (ADR-105, ADR-106): today, yesterday, this/last month and this/last year, each with the
// period it's compared with and the % change (null when the previous period had no visitors).
import type { NextRequest } from "next/server";
import { checkShowroomKey, json } from "@/server/showroom-api";
import { getShowroomSummary } from "@/server/services/showroom.service";

export async function GET(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  return json(200, await getShowroomSummary());
}
