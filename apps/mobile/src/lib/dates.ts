// Kept in sync by hand with apps/web/src/lib/dates.ts.
const pad = (n: number) => String(n).padStart(2, "0");

const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Today in the user's local timezone, as YYYY-MM-DD. Not
 *  `toISOString().slice(0, 10)`: that is UTC, which is already tomorrow on a
 *  Canadian evening. */
export const todayKey = () => dayKey(new Date());

/** The local day a timestamp falls on, as YYYY-MM-DD. */
export const localDate = (timestamp: string) => dayKey(new Date(timestamp));

/**
 * Default date for a new entry in the month being viewed: today when that's the
 * current month, otherwise the 1st (so the entry stays inside the viewed month).
 */
export function defaultEntryDate(monthKey: string) {
  const today = todayKey();
  return today.startsWith(monthKey) ? today : `${monthKey}-01`;
}

/** Last day of a month: "2026-02" → "2026-02-28" (leap-aware). */
export function endOfMonth(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return `${y}-${pad(m!)}-${pad(new Date(y!, m!, 0).getDate())}`;
}
