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

/**
 * The count on the product page's sales card (ADR-134): exact below 100 ("1 home", "30 homes"),
 * rounded down to the ten with a plus from 100 ("120+ homes", "1,230+ homes"), which reads as
 * modest rather than precise-sounding at larger sizes.
 */
export function homesLabel(units: number): string {
  const n = Math.max(0, Math.floor(units));
  if (n < 100) return `${n} ${n === 1 ? "home" : "homes"}`;
  return `${(Math.floor(n / 10) * 10).toLocaleString("en-US")}+ homes`;
}

/**
 * True when the bump should run on `today` (both "YYYY-MM-DD" Dhaka days): the admin hasn't
 * switched it off (ADR-137) and it hasn't run yet today.
 */
export function bumpDue(
  state: { enabled: boolean; lastBumpedOn: string | null },
  today: string,
): boolean {
  return state.enabled && state.lastBumpedOn !== today;
}
