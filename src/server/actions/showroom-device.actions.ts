"use server";
// Salesmen and their phones from the admin (ADR-116): requireAdmin → Showroom PIN (ADR-143) → Zod
// → service → revalidate.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { normalizeSalesman } from "@/lib/showroom";
import { requireAdmin } from "@/server/services/auth.service";
import { SHOWROOM_LOCKED_ERROR, hasShowroomAccess } from "@/server/services/showroom-pin.service";
import {
  addSalesman,
  makePairCode,
  removePhone,
  removeSalesman,
} from "@/server/services/showroom-device.service";

const idSchema = z.number().int().min(1).max(2_147_483_647);
const nameSchema = z
  .string()
  .transform((v) => normalizeSalesman(v).salesman)
  .pipe(z.string().min(1, "Type the salesman's name").max(60, "Keep names under 60 characters"));

const refresh = () => revalidatePath("/admin/showroom");

export async function addSalesmanAction(name: string): Promise<ActionResult<{ name: string }>> {
  const admin = await requireAdmin();
  if (!(await hasShowroomAccess(admin))) return { ok: false, error: SHOWROOM_LOCKED_ERROR };
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the name." };
  }
  const salesman = await addSalesman(parsed.data);
  refresh();
  return { ok: true, data: { name: salesman.name } };
}

export async function removeSalesmanAction(id: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!(await hasShowroomAccess(admin))) return { ok: false, error: SHOWROOM_LOCKED_ERROR };
  if (!idSchema.safeParse(id).success || !(await removeSalesman(id))) {
    return { ok: false, error: "That salesman isn't in the list." };
  }
  refresh();
  return { ok: true };
}

/** A one-time connect code for a salesman's phone; shown once, never stored in plain. */
export async function connectPhoneAction(
  salesmanId: number,
): Promise<ActionResult<{ code: string; expiresAt: string }>> {
  const admin = await requireAdmin();
  if (!(await hasShowroomAccess(admin))) return { ok: false, error: SHOWROOM_LOCKED_ERROR };
  if (!idSchema.safeParse(salesmanId).success) {
    return { ok: false, error: "That salesman isn't in the list." };
  }
  const made = await makePairCode(salesmanId);
  if (!made) return { ok: false, error: "That salesman isn't in the list." };
  return { ok: true, data: { code: made.code, expiresAt: made.expiresAt.toISOString() } };
}

export async function removePhoneAction(id: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!(await hasShowroomAccess(admin))) return { ok: false, error: SHOWROOM_LOCKED_ERROR };
  if (!idSchema.safeParse(id).success || !(await removePhone(id))) {
    return { ok: false, error: "That phone is already removed." };
  }
  refresh();
  return { ok: true };
}
