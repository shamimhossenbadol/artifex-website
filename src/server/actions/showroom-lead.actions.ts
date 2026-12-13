"use server";
// Showroom leads from the admin (ADR-112, ADR-116): requireAdmin → Showroom PIN (ADR-143) → Zod →
// service → revalidate.
// The admin may log a customer on any past day (corrections) and change or delete any lead.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { showroomDaySchema } from "@/lib/showroom";
import { parseLead } from "@/lib/showroom-leads";
import { requireAdmin } from "@/server/services/auth.service";
import { SHOWROOM_LOCKED_ERROR, hasShowroomAccess } from "@/server/services/showroom-pin.service";
import { changeLead, createLead, removeLead } from "@/server/services/showroom-lead.service";

function refresh() {
  revalidatePath("/admin/showroom");
  revalidatePath("/admin");
}

const fieldErrors = (issues: { path: string; message: string }[]) => {
  const out: Record<string, string[]> = {};
  for (const i of issues) (out[i.path || "_form"] ??= []).push(i.message);
  return out;
};

const validId = (id: number) => Number.isInteger(id) && id >= 1 && id <= 2_147_483_647;

export async function saveLeadAction(input: {
  id?: number;
  date: string;
  lead: Record<string, unknown>;
}): Promise<ActionResult<{ id: number }>> {
  const admin = await requireAdmin();
  if (!(await hasShowroomAccess(admin))) return { ok: false, error: SHOWROOM_LOCKED_ERROR };
  const parsed = parseLead(input.lead);
  if (!parsed.ok) {
    return {
      ok: false,
      error: "Please answer the highlighted questions.",
      fieldErrors: fieldErrors(parsed.issues),
    };
  }
  try {
    if (input.id !== undefined) {
      if (!validId(input.id)) return { ok: false, error: "That lead doesn't exist." };
      const lead = await changeLead(input.id, parsed.data, "admin");
      if (!lead) return { ok: false, error: "That lead doesn't exist." };
      refresh();
      return { ok: true, data: { id: lead.id } };
    }
    const day = showroomDaySchema().safeParse(input.date);
    if (!day.success) {
      return { ok: false, error: day.error.issues[0]?.message ?? "Check the date." };
    }
    const { lead } = await createLead(day.data, parsed.data, "admin");
    refresh();
    return { ok: true, data: { id: lead.id } };
  } catch (err) {
    console.error("[showroom.lead.save]", err);
    return { ok: false, error: "The lead couldn't be saved. Try again." };
  }
}

export async function deleteLeadAction(id: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!(await hasShowroomAccess(admin))) return { ok: false, error: SHOWROOM_LOCKED_ERROR };
  if (!validId(id)) return { ok: false, error: "That lead doesn't exist." };
  try {
    if (!(await removeLead(id, "admin"))) return { ok: false, error: "That lead doesn't exist." };
    refresh();
    return { ok: true };
  } catch (err) {
    console.error("[showroom.lead.delete]", err);
    return { ok: false, error: "The lead couldn't be deleted. Try again." };
  }
}
