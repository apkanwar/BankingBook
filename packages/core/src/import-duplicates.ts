/**
 * Spots imported transactions that are probably in the book already: the same
 * bank file twice, a screenshot of something typed in by hand, a bill that's
 * already a recurring expense.
 */

export interface ExpenseLike {
  /** YYYY-MM-DD. */
  date: string;
  amount: number;
  description: string;
}

export interface DuplicateMatch {
  /** What the matching expense is called in the book. */
  description: string;
  /** Same name too, so almost certainly the same purchase. Without it, it's
   *  only a purchase of the same amount on the same day. */
  sameName: boolean;
}

/** How the import screens word it. */
export const duplicateNote = (m: DuplicateMatch): string =>
  m.sameName ? "Already in your book" : `Same date and amount as ${m.description}`;

const plain = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * For each imported row, the expense it matches, or null. An expense matches
 * one row at most, so two $5 coffees on a day when the book has one leave the
 * second unmatched. Money coming in (`credit`) never matches an expense.
 */
export function findDuplicates(
  rows: (ExpenseLike & { credit?: boolean })[],
  existing: ExpenseLike[],
): (DuplicateMatch | null)[] {
  const key = (e: ExpenseLike) => `${e.date}|${Math.round(e.amount * 100)}`;
  const unmatched = new Map<string, string[]>();
  for (const e of existing) {
    const same = unmatched.get(key(e));
    if (same) same.push(e.description);
    else unmatched.set(key(e), [e.description]);
  }
  const found: (DuplicateMatch | null)[] = rows.map(() => null);
  // Names first, so a looser match can't take the expense another row is.
  for (const sameName of [true, false])
    rows.forEach((row, i) => {
      if (found[i] || row.credit) return;
      const names = unmatched.get(key(row)) ?? [];
      const at = sameName ? names.findIndex((n) => plain(n) === plain(row.description)) : 0;
      const [description] = at < 0 ? [] : names.splice(at, 1);
      if (description !== undefined) found[i] = { description, sameName };
    });
  return found;
}
