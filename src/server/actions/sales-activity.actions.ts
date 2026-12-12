"use server";
// Daily sales bump (ADR-132), called once by the admin shell when the panel opens, and its
// on/off switch in Settings → Business (ADR-137).
// requireAdmin first; the switch validates its one boolean with Zod.
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/services/auth.service";
import { runDailySalesBump, setSalesBumpEnabled } from "@/server/services/sales-activity.service";

export async function dailySalesBumpAction(): Promise<void> {
  // allowPasswordChange: never redirect away from the password page over a background call.
  const admin = await requireAdmin({ allowPasswordChange: true });
  if (admin.mustChangePassword) return;
  try {
    const slugs = await runDailySalesBump();
    if (slugs.length === 0) return;
    // Stale-while-revalidate (not updateTag): the admin page stays as it is, and the public
    // product pages pick up the new numbers on their next visit.
    revalidateTag("products", "max");
    for (const slug of slugs) revalidateTag(`product:${slug}`, "max");
  } catch (err) {
    // Never break the admin panel over this; a failed bump rolls back, so the next visit retries.
    console.error("[sales.dailyBump]", err);
  }
}

/** Settings → Business switch (ADR-137): stops or restarts the daily sales bump. */
export async function setSalesBumpEnabledAction(enabled: boolean): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.boolean().safeParse(enabled);
  if (!parsed.success) return { ok: false, error: "Unknown setting." };
  if (!(await setSalesBumpEnabled(parsed.data))) {
    return { ok: false, error: "Settings haven't been created yet. Save Settings once first." };
  }
  revalidatePath("/admin/settings");
  return {
    ok: true,
    message: parsed.data
      ? "Daily sales bump is on: 5 products gain 1 sale each day."
      : "Daily sales bump is off: sales counts only change when you edit them.",
  };
}
