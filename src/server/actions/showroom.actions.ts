"use server";
// Showroom day corrections from the admin (ADR-105): requireAdmin → Zod → service. The saved list
// replaces the day's list, so removing a row in the editor removes that salesman for the day.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { showroomSaveSchema } from "@/lib/showroom";
import { requireAdmin } from "@/server/services/auth.service";
import { saveShowroomDay } from "@/server/services/showroom.service";

export async function saveShowroomDayAction(input: {
  date: string;
  entries: { salesman: string; visitors: number }[];
}): Promise<ActionResult<{ total: number }>> {
  await requireAdmin();
  const parsed = showroomSaveSchema().safeParse({ ...input, mode: "replace" });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the counts." };
  }
  const day = await saveShowroomDay(parsed.data, "admin");
  revalidatePath("/admin/showroom");
  revalidatePath("/admin");
  return { ok: true, data: { total: day.total } };
}
