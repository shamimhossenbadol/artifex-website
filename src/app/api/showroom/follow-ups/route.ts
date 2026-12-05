// GET /api/showroom/follow-ups (ADR-112): Hot and Follow-up leads due today or overdue (oldest due
// first), optionally for one salesman: the app's "who to call back today" list.
import type { NextRequest } from "next/server";
import { dhakaToday, normalizeSalesman } from "@/lib/showroom";
import { checkShowroomKey, json } from "@/server/showroom-api";
import { getDueFollowUps, leadJson } from "@/server/services/showroom-lead.service";

export async function GET(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const name = request.nextUrl.searchParams.get("salesman")?.slice(0, 60).trim();
  const today = dhakaToday();
  const leads = await getDueFollowUps(today, name ? normalizeSalesman(name).key : undefined);
  return json(200, { date: today, count: leads.length, leads: leads.map(leadJson) });
}
