// Daily sales bump (ADR-132): once per Dhaka day, the first admin visit adds 1 to the sales
// count of up to 5 random products whose sales card is on, so the numbers grow naturally.
// The admin can still type any number in the product form.

/** Products bumped per day. */
export const DAILY_SALES_BUMP = 5;

/**
 * Picks up to `n` distinct items at random (partial Fisher–Yates). `random` returns [0, 1) and is
 * injectable for tests.
 */
export function pickRandom<T>(
  items: readonly T[],
  n: number,
  random: () => number = Math.random,
): T[] {
  const pool = [...items];
  const take = Math.min(Math.max(0, Math.floor(n)), pool.length);
  for (let i = 0; i < take; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, take);
}

/** True when the bump hasn't run yet on `today` (both "YYYY-MM-DD" Dhaka days). */
export function bumpDue(lastBumpedOn: string | null, today: string): boolean {
  return lastBumpedOn !== today;
}
