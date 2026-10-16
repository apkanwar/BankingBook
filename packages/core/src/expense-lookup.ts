/**
 * Expense lookup: group a year's expense rows by description so a user can
 * pick a few ("McDonald's", "Tim Hortons") and see how many times and how much
 * they spent on them, per month or for the whole year.
 */

export interface LookupRow {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
}

export interface DescriptionSummary {
  key: string; // normalized description, used for selection
  label: string; // most common spelling, for display
  count: number;
  total: number;
}

export interface LookupMonth {
  month: number; // 1–12
  count: number;
  total: number;
  /** Per selected description: times and spend this month. */
  byKey: Record<string, { count: number; total: number }>;
}

/**
 * Tidy a description before it's saved: iPhone "smart punctuation" turns a typed
 * ' into ’, which made "McDonald’s" and "McDonald's" two different expenses.
 * Curly quotes become straight, non-breaking spaces become spaces, and runs of
 * spaces collapse.
 */
export const cleanDescription = (s: string) =>
  s
    .replace(/[\u2018\u2019\u02BC\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u00A0\u2007\u202F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Case-, spacing- and quote-insensitive key, so "Tim Hortons" and "tim  hortons" match. */
export const descriptionKey = (s: string) => cleanDescription(s).toLowerCase();

/** Every distinct description with its total times and spend, biggest spend first. */
export function summarizeDescriptions(rows: LookupRow[]): DescriptionSummary[] {
  const groups = new Map<string, { count: number; total: number; spellings: Map<string, number> }>();
  for (const r of rows) {
    const key = descriptionKey(r.description);
    if (!key) continue;
    const g = groups.get(key) ?? { count: 0, total: 0, spellings: new Map() };
    g.count += 1;
    g.total += r.amount;
    const label = cleanDescription(r.description);
    g.spellings.set(label, (g.spellings.get(label) ?? 0) + 1);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([key, g]) => {
      let label = key;
      let best = 0;
      for (const [s, n] of g.spellings) if (n > best) [label, best] = [s, n];
      return { key, label, count: g.count, total: g.total };
    })
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

/** Times and spend per month (only months with a match) for the selected descriptions. */
export function lookupByMonth(rows: LookupRow[], keys: string[]): LookupMonth[] {
  const wanted = new Set(keys);
  const months = new Map<number, LookupMonth>();
  for (const r of rows) {
    const key = descriptionKey(r.description);
    if (!wanted.has(key)) continue;
    const month = Number(r.date.slice(5, 7));
    const m = months.get(month) ?? { month, count: 0, total: 0, byKey: {} };
    m.count += 1;
    m.total += r.amount;
    const k = (m.byKey[key] ??= { count: 0, total: 0 });
    k.count += 1;
    k.total += r.amount;
    months.set(month, m);
  }
  return [...months.values()].sort((a, b) => a.month - b.month);
}
