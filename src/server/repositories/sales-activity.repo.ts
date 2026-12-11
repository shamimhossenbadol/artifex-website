// Daily sales bump queries (ADR-132). Touches SiteSetting.salesBumpedOn (the once-a-day claim)
// and Product.salesCount, in one transaction so a failed bump doesn't use up the day.
import { db } from "@/lib/db";
import { MAX_SALES_COUNT } from "@/lib/validation/product";

/** Cheap pre-check so most admin visits don't open a transaction. */
export async function lastSalesBumpDay(): Promise<string | null> {
  const row = await db.siteSetting.findUnique({
    where: { id: 1 },
    select: { salesBumpedOn: true },
  });
  return row?.salesBumpedOn ?? null;
}

/**
 * Claims `today` and bumps the products `pick` chooses, atomically. The conditional update is the
 * lock: only one request per day changes the row, so parallel admin visits can't bump twice.
 * Returns the slugs bumped, or null when the day was already claimed.
 */
export async function claimAndBumpSales(
  today: string,
  pick: (ids: number[]) => number[],
): Promise<string[] | null> {
  return db.$transaction(async (tx) => {
    const claimed = await tx.siteSetting.updateMany({
      where: { id: 1, OR: [{ salesBumpedOn: null }, { salesBumpedOn: { not: today } }] },
      data: { salesBumpedOn: today },
    });
    if (claimed.count === 0) return null;

    const candidates = await tx.product.findMany({
      where: { showSalesCount: true, status: "PUBLISHED", salesCount: { lt: MAX_SALES_COUNT } },
      select: { id: true, slug: true },
    });
    const chosen = new Set(pick(candidates.map((c) => c.id)));
    if (chosen.size === 0) return [];
    await tx.product.updateMany({
      where: { id: { in: [...chosen] } },
      data: { salesCount: { increment: 1 } },
    });
    return candidates.filter((c) => chosen.has(c.id)).map((c) => c.slug);
  });
}
