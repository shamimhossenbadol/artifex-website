import type { Metadata } from "next";
import { z } from "zod";
import { CouponsView } from "@/components/admin/reviews/CouponsView";
import { requireAdmin } from "@/server/services/auth.service";
import { getCouponsPage } from "@/server/services/review-coupon.service";

export const metadata: Metadata = { title: "Coupons" };

const querySchema = z.object({
  code: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => (v ? v : undefined))
      .catch(undefined),
  ),
});

/**
 * Review coupons (ADR-125, ADR-126): on/off switch, counters, code lookup with the one-time
 * Reveal, and the latest coupons. A discount is never shown before it's revealed.
 */
export default async function CouponsAdminPage({
  searchParams,
}: PageProps<"/admin/reviews/coupons">) {
  await requireAdmin();
  const { code } = querySchema.parse(await searchParams);
  return <CouponsView page={await getCouponsPage(code)} code={code} />;
}
