/**
 * Yearly savings goals: the savings % a year's months use when they have no
 * month override of their own. Keyed by year ("2026"), so setting next year's
 * goal never changes the rate this year's numbers were calculated with.
 */
export type YearlySavingsGoals = Record<string, number>;

/** A new account's goal, before any year has one. */
export const DEFAULT_SAVINGS_GOAL = 50;

/**
 * The goal for `year`: its own entry, else the nearest earlier year's (a new
 * year carries the last goal over until one is set), else the earliest later
 * year's (years before the first goal), else DEFAULT_SAVINGS_GOAL.
 */
export function savingsGoalForYear(
  goals: YearlySavingsGoals,
  year: number,
): number {
  const own = goals[String(year)];
  if (own !== undefined) return own;
  let earlier: number | null = null;
  let later: number | null = null;
  for (const key of Object.keys(goals)) {
    const y = Number(key);
    if (!Number.isInteger(y)) continue;
    if (y < year && (earlier === null || y > earlier)) earlier = y;
    if (y > year && (later === null || y < later)) later = y;
  }
  const from = earlier ?? later;
  return from === null ? DEFAULT_SAVINGS_GOAL : goals[String(from)]!;
}

/**
 * `goals` with each of `years` that has no goal pinned to the one it currently
 * resolves to, or `goals` itself when none were missing. Pinning a year once
 * it's under way (or has data) stops later edits to another year from
 * carrying into it.
 */
export function withPinnedYears(
  goals: YearlySavingsGoals,
  years: number[],
): YearlySavingsGoals {
  let next = goals;
  for (const year of [...years].sort((a, b) => a - b)) {
    if (next[String(year)] !== undefined) continue;
    next = { ...next, [String(year)]: savingsGoalForYear(next, year) };
  }
  return next;
}
