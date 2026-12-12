// Daily sales bump queries (ADR-132, ADR-137). Touches SiteSetting.salesBumpedOn (the once-a-day
// claim), SiteSetting.salesBumpEnabled (the admin's on/off switch) and Product.salesCount; the
// claim and the bump share one transaction so a failed bump doesn't use up the day.
import { db } from "@/lib/db";
import { MAX_SALES_COUNT } from "@/lib/validation/product";

/** Cheap pre-check so most admin visits don't open a transaction. On when settings don't exist. */
export async function salesBumpState(): Promise<{ enabled: boolean; lastBumpedOn: string | null }> {
  const row = await db.siteSetting.findUnique({
    where: { id: 1 },
    select: { salesBumpEnabled: true, salesBumpedOn: true },
  });
  return { enabled: row?.salesBumpEnabled ?? true, lastBumpedOn: row?.salesBumpedOn ?? null };
}

/** Saves the switch; false when the settings row doesn't exist yet. */
export async function saveSalesBumpEnabled(enabled: boolean): Promise<boolean> {
  const res = await db.siteSetting.updateMany({
    where: { id: 1 },
    data: { salesBumpEnabled: enabled },
  });
  return res.count === 1;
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
      // salesBumpEnabled here too: switching it off mid-request still wins.
      where: {
        id: 1,
        salesBumpEnabled: true,
        OR: [{ salesBumpedOn: null }, { salesBumpedOn: { not: today } }],
      },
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
