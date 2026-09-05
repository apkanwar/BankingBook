/**
 * Payment-plan ranking, shared so "the next plan due" means the same thing on
 * the dashboard card, the mobile dashboard, and a plan-payoff quick action.
 * Previously this lived duplicated verbatim in both dashboard files.
 */

import { round2 } from "./calc";

/** The slice of a payment plan this module needs. Both apps' `PaymentPlan` satisfies it. */
export interface PlanLike {
  name: string;
  items: { amount: number }[];
  payments: { date: string; amount: number }[];
  startDate: string | null;
}

export interface PlanAsOf {
  totalCost: number;
  /** Σ payments dated in or before `monthKey`. */
  paidUpTo: number;
  /** The month the cumulative payments first cover the cost, or null if never. */
  completionMonth: string | null;
}

/** A plan's totals as of `monthKey`: paid-to-date and the month it completes.
 *  Sums are round2'd at each step so a sub-cent float can't make a fully-paid
 *  plan look unpaid (357 + 319.57 = 676.5699… < 676.57). */
export function planAsOf(plan: PlanLike, monthKey: string): PlanAsOf {
  const totalCost = round2(plan.items.reduce((s, i) => s + i.amount, 0));
  const sorted = [...plan.payments].sort((a, b) => a.date.localeCompare(b.date));
  let cum = 0;
  let completionMonth: string | null = null;
  for (const p of sorted) {
    cum = round2(cum + p.amount);
    if (completionMonth === null && totalCost > 0 && cum >= totalCost) {
      completionMonth = p.date.slice(0, 7);
    }
  }
  const paidUpTo = round2(
    sorted
      .filter((p) => p.date.slice(0, 7) <= monthKey)
      .reduce((s, p) => s + p.amount, 0),
  );
  return { totalCost, paidUpTo, completionMonth };
}

/**
 * Plans still worth showing (and paying) in `monthKey`, most relevant first.
 *
 * Each plan is evaluated AS OF the viewed month: it stays while it still has a
 * balance that month, and in the month it gets paid off — but not after. Plans
 * with no costs (nothing to pay off) never appear.
 *
 * Order decides what the user actually sees, and which plan a payoff lands on:
 * plans being paid *this* month first, then the ones finishing soonest, then the
 * ones whose trip starts soonest, then by name. Without this the caller gets
 * whatever order the plans happened to hydrate in, so a 2027 trip with nothing
 * paid could bump the plan you're actively paying off.
 */
export function activePlanOrder<T extends PlanLike>(
  plans: T[],
  monthKey: string,
): T[] {
  const priority = (plan: T) => {
    const { completionMonth } = planAsOf(plan, monthKey);
    return {
      payingNow: plan.payments.some((p) => p.date.startsWith(monthKey)) ? 0 : 1,
      completes: completionMonth ?? "9999-12",
      starts: plan.startDate ?? "9999-12-31",
    };
  };
  return plans
    .filter((plan) => {
      const { totalCost, completionMonth } = planAsOf(plan, monthKey);
      if (totalCost <= 0) return false;
      return completionMonth === null || monthKey <= completionMonth;
    })
    .sort((a, b) => {
      const x = priority(a);
      const y = priority(b);
      return (
        x.payingNow - y.payingNow ||
        x.completes.localeCompare(y.completes) ||
        x.starts.localeCompare(y.starts) ||
        a.name.localeCompare(b.name)
      );
    });
}
