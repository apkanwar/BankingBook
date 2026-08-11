const pad = (n: number) => String(n).padStart(2, "0");

/** Today in the user's local timezone, as YYYY-MM-DD. */
export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Default date for a new entry in the month being viewed: today when that's the
 * current month, otherwise the 1st (so the entry stays inside the viewed month).
 */
export function defaultEntryDate(monthKey: string) {
  const today = todayKey();
  return today.startsWith(monthKey) ? today : `${monthKey}-01`;
}
