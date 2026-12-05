// One showroom lead for the Android app (ADR-112).
// GET: the lead. PATCH: change the fields sent (e.g. Follow-up → Sold); the app may change today's
// leads and open follow-ups. DELETE: remove one of today's leads (a mistake); its head count comes
// off the salesman's day.
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { MAX_LEAD_BODY_BYTES } from "@/lib/showroom-leads";
import { checkShowroomKey, json, parseId, readJsonBody } from "@/server/showroom-api";
import { changeLead, getLead, leadJson, removeLead } from "@/server/services/showroom-lead.service";

type Ctx = RouteContext<"/api/showroom/leads/[id]">;
const notFound = () => json(404, { error: "That lead doesn't exist." });

export async function GET(request: NextRequest, ctx: Ctx): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const id = parseId((await ctx.params).id);
  const lead = id ? await getLead(id) : null;
  return lead ? json(200, { lead: leadJson(lead) }) : notFound();
}

export async function PATCH(request: NextRequest, ctx: Ctx): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const id = parseId((await ctx.params).id);
  if (!id) return notFound();
  const read = await readJsonBody(request, MAX_LEAD_BODY_BYTES);
  if (!read.ok) return read.response;
  if (!read.body || typeof read.body !== "object" || Array.isArray(read.body)) {
    return json(400, { error: "Send the fields to change as a JSON object." });
  }
  try {
    const result = await changeLead(id, read.body as Record<string, unknown>, "app", {
      todayOnly: true,
    });
    if (!result.ok) {
      return json(result.status, {
        error: result.error,
        ...(result.issues ? { issues: result.issues } : {}),
      });
    }
    revalidatePath("/admin/showroom");
    return json(200, { lead: leadJson(result.lead) });
  } catch (err) {
    console.error("[api.showroom.leads.patch]", err);
    return json(500, { error: "The lead couldn't be saved. Try again." });
  }
}

export async function DELETE(request: NextRequest, ctx: Ctx): Promise<Response> {
  const denied = checkShowroomKey(request);
  if (denied) return denied;
  const id = parseId((await ctx.params).id);
  if (!id) return notFound();
  try {
    const result = await removeLead(id, "app", { todayOnly: true });
    if (!result.ok) return json(result.status, { error: result.error });
    revalidatePath("/admin/showroom");
    return json(200, { deleted: true });
  } catch (err) {
    console.error("[api.showroom.leads.delete]", err);
    return json(500, { error: "The lead couldn't be deleted. Try again." });
  }
}
