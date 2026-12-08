"use server";
// Review coupons in the admin (ADR-125): requireAdmin → Zod → service → revalidate.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/services/auth.service";
import { revealCoupon, setCouponsEnabled } from "@/server/services/review-coupon.service";

const PAGE = "/admin/reviews/coupons";
const codeSchema = z.string().trim().min(1).max(40);

/** Shows a coupon's discount once; the coupon is used from then on. */
export async function revealCouponAction(
  code: string,
): Promise<ActionResult<{ code: string; percent: number }>> {
  await requireAdmin();
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, error: "Type a coupon code." };
  const result = await revealCoupon(parsed.data);
  if (!result.ok) return result;
  revalidatePath(PAGE);
  return {
    ok: true,
    data: { code: result.code, percent: result.percent },
    message: `${result.percent}% off. The coupon is now used.`,
  };
}

export async function setCouponsEnabledAction(enabled: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (typeof enabled !== "boolean") return { ok: false, error: "Unknown setting." };
  if (!(await setCouponsEnabled(enabled))) {
    return { ok: false, error: "Settings haven't been created yet. Save Settings once first." };
  }
  revalidatePath(PAGE);
  return {
    ok: true,
    message: enabled
      ? "Coupons are on: invited reviews earn a coupon."
      : "Coupons are off: invited reviews earn nothing.",
  };
}
