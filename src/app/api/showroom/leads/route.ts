// The salesmen's app API (ADR-112, ADR-116; docs/features/showroom-leads.md). Needs a connected
// phone (POST /api/showroom/pair). POST logs one customer for today (Dhaka) under the phone's
// salesman; GET returns who the phone belongs to and the option lists. Never cached.
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { dhakaToday } from "@/lib/showroom";
import { MAX_LEAD_BODY_BYTES, leadOptions, parseLeadCreate } from "@/lib/showroom-leads";
import { json, readJsonBody, requirePhone } from "@/server/showroom-api";
import { createLead, leadJson } from "@/server/services/showroom-lead.service";

export async function POST(request: NextRequest): Promise<Response> {
  const phone = await requirePhone(request);
  if (!phone.ok) return phone.response;
  const read = await readJsonBody(request, MAX_LEAD_BODY_BYTES);
  if (!read.ok) return read.response;
  if (!read.body || typeof read.body !== "object" || Array.isArray(read.body)) {
    return json(400, { error: "Send the lead as a JSON object." });
  }

  // The salesman is the phone's, whatever the body says.
  const parsed = parseLeadCreate({ ...read.body, salesman: phone.salesman });
  if (!parsed.ok) return json(400, { error: "Some values are not valid.", issues: parsed.issues });

  try {
    // The server picks the day (today in Dhaka), so a wrong phone clock can't move a lead.
    const { lead, created } = await createLead(
      dhakaToday(),
      parsed.data.lead,
      "app",
      parsed.data.clientId,
    );
    if (created) {
      revalidatePath("/admin/showroom");
      revalidatePath("/admin");
    }
    return json(created ? 201 : 200, { created, lead: leadJson(lead) });
  } catch (err) {
    console.error("[api.showroom.leads]", err);
    return json(500, { error: "The lead couldn't be saved. Try again." });
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  const phone = await requirePhone(request);
  if (!phone.ok) return phone.response;
  return json(200, leadOptions(phone.salesman));
}
