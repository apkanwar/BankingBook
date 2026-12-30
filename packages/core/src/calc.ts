/**
 * BankingBook's single source of truth for all money math.
 * Imported by both apps/web and apps/mobile so the numbers can never drift.
 *
 * Budget identity (zero-based):
 *   Remaining = Income − Savings − Expenses
 *
 * A savings *percentage* target is identical to an *expense cap*:
 *   Set aside      = Income × savings% + recurring investments from chequing
 *   Expense budget = Income − Set aside
 *   Spendable left = Expense budget − Expenses
 *   Month-end: any positive Spendable left sweeps into Savings.
 */

export const round2 = (n: number): number => Math.round(n * 100) / 100;
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

export interface MonthInputs {
  /** Σ income recorded in the month */
  income: number;
  /** Σ expenses in the month (one_time + recurring + plan) */
  expenses: number;
  /** Σ savings rows the user explicitly added (excludes auto-sweep) */
  explicitSavings: number;
  /** effective target: month override ?? profile default, 0–100 */
  savingsPercent: number;
  /** Recurring contributions from chequing dated in the month. Set aside on
   *  top of the savings target, so they're not spending money. */
  investments?: number;
}

export interface MonthSummary {
  /** target% × income — the recommended amount to save */
  targetSavings: number;
  /** targetSavings + the month's recurring investments from chequing */
  setAside: number;
  /** income − setAside — the headline spending cap */
  expenseBudget: number;
  /** expenseBudget − expenses — the headline "left to spend" */
  spendableLeft: number;
  /** positive spendableLeft that sweeps into savings at month-end */
  sweep: number;
  /** what actually ends up saved: the target plus any sweep, minus any overage
   *  — an overspent month funds the overage out of its own savings. */
  actualSavings: number;
  /** actualSavings / income, as a percentage */
  savingsRate: number;
  /** true while expenses are within the budget */
  onTrack: boolean;
  /** How far expenses ran past the budget (0 when on track). */
  overBudgetBy: number;
  /** The slice of the overage this month's own savings couldn't absorb — paid
   *  out of chequing, i.e. money earlier months saved. Still counts against
   *  the year (actualSavings stays signed); the month itself just reads 0. */
  fromChequing: number;
  /** Spendable Left as shown: an overage is covered (first by this month's
   *  savings, then by chequing), so it never reads below $0.00. */
  spendableShown: number;
  /** Saved as shown: a month that draws on chequing saved $0.00 this month. */
  savedShown: number;
}

export function monthSummary(m: MonthInputs): MonthSummary {
  const targetSavings = round2(m.income * (m.savingsPercent / 100));
  const investments = round2(m.investments ?? 0);
  const setAside = round2(targetSavings + investments);
  const expenseBudget = round2(m.income - setAside);
  // `|| 0` collapses negative zero (a sub-cent float overage that rounds to
  // 0.00) to a clean positive 0, so it never renders as "-$0.00".
  const spendableLeft = round2(expenseBudget - m.expenses) || 0;
  const sweep = Math.max(0, spendableLeft);
  // A month that ran over budget did not hit its target: the overage came out
  // of the savings. `sweep` stays a deposit and never goes negative, but actual
  // savings has to absorb the shortfall, or a month reports "saved 55%" and
  // "over budget by $296.49" in the same breath. Identical to
  // `explicitSavings + sweep` whenever the month is on track. Investments
  // count as saved (they're money kept, just moved into an account).
  const actualSavings = round2(m.explicitSavings + investments + spendableLeft);
  return {
    targetSavings,
    setAside,
    expenseBudget,
    spendableLeft,
    sweep,
    actualSavings,
    savingsRate: m.income ? round2((actualSavings / m.income) * 100) : 0,
    // Tied to the rounded value so a displayed 0.00 always reads as on-track.
    onTrack: spendableLeft >= 0,
    overBudgetBy: Math.max(0, -spendableLeft),
    fromChequing: Math.max(0, -actualSavings),
    spendableShown: Math.max(0, spendableLeft),
    savedShown: Math.max(0, actualSavings),
  };
}

/**
 * What the Savings Rate cards explain in their ⓘ tooltip. The rate counts
 * recurring investments from chequing as saved, but a month's target is set
 * aside before them, so the two don't compare directly. `month` splits the
 * rate into the part that counts toward the target and the part invested;
 * leave it out for a whole year. A blank line separates the two paragraphs.
 */
export function savingsRateInfo(
  month: { income: number; investments: number; savingsRate: number; targetPercent: number } | null,
  /** Percent formatter (the apps pass formatPercentAccounting). */
  fmt: (percent: number) => string,
): string {
  const what = (period: string) =>
    `The share of the ${period}'s income you didn't spend, including recurring investments from chequing.`;
  if (!month) return what("year");
  const target = `Your ${fmt(month.targetPercent)} target doesn't count those investments`;
  if (!(month.income > 0) || !(month.investments > 0)) return `${what("month")}\n\n${target}.`;
  const invested = round2((month.investments / month.income) * 100);
  const toward = round2(month.savingsRate - invested);
  return `${what("month")}\n\n${target}: you saved ${fmt(toward)} toward it and invested ${fmt(invested)}.`;
}

export interface PlanTotals {
  totalCost: number;
  totalPaid: number;
  totalRemaining: number;
}

/** Payment-plan rollup → your Japan Trip table's Total Cost / Total Remaining. */
export function planTotals(
  itemAmounts: number[],
  paymentAmounts: number[],
): PlanTotals {
  const totalCost = round2(sum(itemAmounts));
  const totalPaid = round2(sum(paymentAmounts));
  return { totalCost, totalPaid, totalRemaining: round2(totalCost - totalPaid) };
}
