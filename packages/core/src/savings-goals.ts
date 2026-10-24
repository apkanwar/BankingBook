/**
 * Yearly savings goals: the savings % a year's months use when they have no
 * month override of their own. Keyed by year ("2026"), so setting next year's
 * goal never changes the rate this year's numbers were calculated with.
 */
export type YearlySavingsGoals = Record<string, number>;

/**
 * The goal for `year`: its own entry, else the nearest earlier year's (a new
 * year carries the last goal over until one is set), else `fallback` for years
 * before the first entry.
 */
export function savingsGoalForYear(
  goals: YearlySavingsGoals,
  year: number,
  fallback: number,
): number {
  const own = goals[String(year)];
  if (own !== undefined) return own;
  let best: number | null = null;
  for (const key of Object.keys(goals)) {
    const y = Number(key);
    if (Number.isInteger(y) && y < year && (best === null || y > best)) best = y;
  }
  return best === null ? fallback : goals[String(best)]!;
}

/**
 * `goals` with `year` pinned to the goal it currently resolves to, or `goals`
 * itself when the year already has one. Pinning a year once it's under way
 * stops later edits to an earlier year from carrying into it.
 */
export function withPinnedYear(
  goals: YearlySavingsGoals,
  year: number,
  fallback: number,
): YearlySavingsGoals {
  if (goals[String(year)] !== undefined) return goals;
  return { ...goals, [String(year)]: savingsGoalForYear(goals, year, fallback) };
}
