// Daily sales bump (ADR-132): +1 on up to 5 random products with the sales card on, at most once
// per Dhaka day, run by the first admin panel visit of the day (no cron on shared hosting).
import { bumpDue, DAILY_SALES_BUMP, pickRandom } from "@/lib/sales-activity";
import { dhakaToday } from "@/lib/showroom";
import * as repo from "@/server/repositories/sales-activity.repo";

/** Returns the slugs bumped today by this call ([] when nothing was due or nothing qualified). */
export async function runDailySalesBump(now: Date = new Date()): Promise<string[]> {
  const today = dhakaToday(now);
  if (!bumpDue(await repo.lastSalesBumpDay(), today)) return [];
  const slugs = await repo.claimAndBumpSales(today, (ids) => pickRandom(ids, DAILY_SALES_BUMP));
  return slugs ?? [];
}
