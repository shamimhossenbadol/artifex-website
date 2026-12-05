"use server";
// Showroom leads from the admin (ADR-112): requireAdmin → Zod → service → revalidate. The admin
// may log a lead on any past day (corrections) and change or delete any lead. Saving the form
// sends the whole lead, so it replaces the stored one.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { dhakaToday, showroomDaySchema } from "@/lib/showroom";
import { parseLead } from "@/lib/showroom-leads";
import { requireAdmin } from "@/server/services/auth.service";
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

export async function saveLeadAction(input: {
  id?: number;
  date: string;
  lead: Record<string, unknown>;
}): Promise<ActionResult<{ id: number }>> {
  await requireAdmin();
  const today = dhakaToday();
  try {
    if (input.id !== undefined) {
      if (!Number.isInteger(input.id) || input.id < 1) {
        return { ok: false, error: "That lead doesn't exist." };
      }
      const result = await changeLead(input.id, input.lead, "admin", { replace: true });
      if (!result.ok) {
        return {
          ok: false,
          error: result.issues ? "Please fix the highlighted fields." : result.error,
          ...(result.issues ? { fieldErrors: fieldErrors(result.issues) } : {}),
        };
      }
      refresh();
      return { ok: true, data: { id: result.lead.id } };
    }

    const day = showroomDaySchema().safeParse(input.date);
    if (!day.success) {
      return { ok: false, error: day.error.issues[0]?.message ?? "Check the date." };
    }
    const parsed = parseLead(input.lead, today);
    if (!parsed.ok) {
      return {
        ok: false,
        error: "Please fix the highlighted fields.",
        fieldErrors: fieldErrors(parsed.issues),
      };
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
  await requireAdmin();
  if (!Number.isInteger(id) || id < 1) return { ok: false, error: "That lead doesn't exist." };
  try {
    const result = await removeLead(id, "admin");
    if (!result.ok) return { ok: false, error: result.error };
    refresh();
    return { ok: true };
  } catch (err) {
    console.error("[showroom.lead.delete]", err);
    return { ok: false, error: "The lead couldn't be deleted. Try again." };
  }
}
