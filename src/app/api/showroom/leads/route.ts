// Showroom visitor leads for the Android app (ADR-112, docs/features/showroom-leads.md).
// POST: log a lead for today (Dhaka); its head count is added to that salesman's visitors.
// GET: one day's leads (default today), newest first, optionally by status or salesman.
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { dhakaToday, showroomDaySchema } from "@/lib/showroom";
import { MAX_LEAD_BODY_BYTES, leadQuerySchema, parseLeadCreate } from "@/lib/showroom-leads";
import { checkShowroomKey, json, readJsonBody } from "@/server/showroom-api";
import { createLead, getDayLeads, leadJson } from "@/server/services/showroom-lead.service";

export async function POST(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const read = await readJsonBody(request, MAX_LEAD_BODY_BYTES);
  if (!read.ok) return read.response;

  // The server picks the day (today in Dhaka), as for the counts.
  const today = dhakaToday();
  const parsed = parseLeadCreate(read.body, today);
  if (!parsed.ok) return json(400, { error: "Some values are not valid.", issues: parsed.issues });

  try {
    const { lead, created } = await createLead(
      today,
      parsed.data.lead,
      "app",
      parsed.data.clientId,
    );
    if (created) revalidatePath("/admin/showroom");
    return json(created ? 201 : 200, { created, lead: leadJson(lead) });
  } catch (err) {
    console.error("[api.showroom.leads]", err);
    return json(500, { error: "The lead couldn't be saved. Try again." });
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const params = request.nextUrl.searchParams;
  const query = leadQuerySchema.safeParse({
    date: params.get("date") ?? undefined,
    status: params.get("status") ?? undefined,
    salesman: params.get("salesman") ?? undefined,
  });
  if (!query.success) {
    return json(400, { error: query.error.issues[0]?.message ?? "Check the filters." });
  }
  const day = showroomDaySchema().safeParse(query.data.date ?? dhakaToday());
  if (!day.success) return json(400, { error: day.error.issues[0]?.message ?? "Check the date." });
  const leads = await getDayLeads(day.data, {
    status: query.data.status,
    salesmanKey: query.data.salesman,
  });
  return json(200, {
    date: day.data,
    count: leads.length,
    visitors: leads.reduce((n, l) => n + l.visitors, 0),
    leads: leads.map(leadJson),
  });
}
