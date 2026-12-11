"use server";
// Daily sales bump (ADR-132), called once by the admin shell when the panel opens.
// requireAdmin first; no input, so nothing to validate.
import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/server/services/auth.service";
import { runDailySalesBump } from "@/server/services/sales-activity.service";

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
