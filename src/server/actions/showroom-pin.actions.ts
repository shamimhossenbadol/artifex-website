"use server";
// Showroom PIN (ADR-143): requireAdmin → Zod → service. The unlock cookie is set by the service.
import { revalidatePath } from "next/cache";
import { invalid, type ActionResult } from "@/lib/action-result";
import { setPinSchema, unlockSchema } from "@/lib/validation/showroom-pin";
import { requireAdmin } from "@/server/services/auth.service";
import {
  lockShowroom,
  setShowroomPin,
  unlockShowroom,
  type PinResult,
} from "@/server/services/showroom-pin.service";

function fail(result: Extract<PinResult, { ok: false }>): ActionResult<never> {
  return {
    ok: false,
    error: result.error,
    fieldErrors: result.field ? { [result.field]: [result.error] } : undefined,
  };
}

export async function unlockShowroomAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = unlockSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const result = await unlockShowroom(admin, parsed.data.pin);
  if (!result.ok) return fail(result);
  revalidatePath("/admin/showroom");
  return { ok: true, message: "Showroom unlocked for 8 hours on this browser." };
}

export async function lockShowroomAction(): Promise<ActionResult> {
  await requireAdmin();
  await lockShowroom();
  revalidatePath("/admin/showroom");
  return { ok: true, message: "Showroom locked." };
}

export async function setShowroomPinAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = setPinSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const result = await setShowroomPin(admin, parsed.data);
  if (!result.ok) return fail(result);
  revalidatePath("/admin/settings");
  revalidatePath("/admin/showroom");
  return {
    ok: true,
    message: "Showroom PIN saved. Other browsers must enter the new PIN.",
  };
}
