// GET /api/showroom/lead-options (ADR-112): every list the app's lead form is built from (statuses
// with the fields they open, lost reasons, interests, sources, budgets, furniture and curtain
// options), with stable values and display labels. Cache it in the app; refresh when `version`
// changes.
import type { NextRequest } from "next/server";
import { leadOptions } from "@/lib/showroom-leads";
import { checkShowroomKey, json } from "@/server/showroom-api";

export async function GET(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  return json(200, leadOptions());
}
