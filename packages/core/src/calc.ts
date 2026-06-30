/**
 * BankingBook's single source of truth for all money math.
 * Imported by both apps/web and apps/mobile so the numbers can never drift.
 *
 * Budget identity (zero-based):
 *   Remaining = Income − Savings − Expenses
 *
 * A savings *percentage* target is identical to an *expense cap*:
 *   Expense budget = Income × (1 − savings%)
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
}

export interface MonthSummary {
  /** target% × income — the recommended amount to save */
  targetSavings: number;
  /** income − targetSavings — the headline spending cap */
  expenseBudget: number;
  /** expenseBudget − expenses — the headline "left to spend" */
  spendableLeft: number;
  /** positive spendableLeft that sweeps into savings at month-end */
  sweep: number;
  /** explicitSavings + sweep — what actually ends up saved */
  actualSavings: number;
  /** actualSavings / income, as a percentage */
  savingsRate: number;
  /** true while expenses are within the budget */
  onTrack: boolean;
}

export function monthSummary(m: MonthInputs): MonthSummary {
  const targetSavings = round2(m.income * (m.savingsPercent / 100));
  const expenseBudget = round2(m.income - targetSavings);
  // `|| 0` collapses negative zero (a sub-cent float overage that rounds to
  // 0.00) to a clean positive 0, so it never renders as "-$0.00".
  const spendableLeft = round2(expenseBudget - m.expenses) || 0;
  const sweep = Math.max(0, spendableLeft);
  const actualSavings = round2(m.explicitSavings + sweep);
  return {
    targetSavings,
    expenseBudget,
    spendableLeft,
    sweep,
    actualSavings,
    savingsRate: m.income ? round2((actualSavings / m.income) * 100) : 0,
    // Tied to the rounded value so a displayed 0.00 always reads as on-track.
    onTrack: spendableLeft >= 0,
  };
}

/** Effective savings % for a month: override wins, else profile default. */
export function effectiveSavingsPercent(
  defaultPercent: number,
  override: number | null | undefined,
): number {
  return override ?? defaultPercent;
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

export interface CategorySlice {
  categoryId: string;
  total: number;
  /** share of total expenses, 0–100 */
  percent: number;
}

/** Aggregate expenses by category for the pie/donut charts. */
export function categoryBreakdown(
  rows: { categoryId: string; amount: number }[],
): CategorySlice[] {
  const totals = new Map<string, number>();
  for (const r of rows) {
    totals.set(r.categoryId, round2((totals.get(r.categoryId) ?? 0) + r.amount));
  }
  const grand = round2(sum([...totals.values()]));
  return [...totals.entries()]
    .map(([categoryId, total]) => ({
      categoryId,
      total,
      percent: grand ? round2((total / grand) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** First-of-month key (YYYY-MM-01) for a given ISO date. */
export function monthKey(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}
