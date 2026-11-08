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
  /** `locked`: paid early on an Auto-Plan trip; Auto-Plan keeps it. */
  payments: { date: string; amount: number; locked?: boolean }[];
  startDate: string | null;
  /** Auto-Plan schedules this plan's payments itself. */
  autoPlan?: boolean;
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

/** One plan's cut of a quick payoff. */
export interface PayoffShare<T> {
  plan: T;
  amount: number;
  /** An Auto-Plan trip paid ahead of its schedule: the payment must be
   *  locked, and so must the trip's scheduled payment for this month. */
  early: boolean;
}

export interface PlanPayoff<T> {
  /** Plans paid, in order, each with what it gets. Empty when blocked. */
  shares: PayoffShare<T>[];
  total: number;
  /** Why nothing can be paid right now, or null. */
  blocked: string | null;
}

/**
 * Splits this month's remaining spendable across the plans that still owe
 * something, in `activePlanOrder`: the next plan gets up to its balance, and
 * whatever's left rolls on to the one after, and so on.
 *
 * Manual plans owe their cost minus EVERY payment, future-dated ones included
 * — a payment already scheduled for a later month is covered, not owed again.
 *
 * Auto-Plan trips are skipped unless `includeAutoPlans`: their balance is
 * already scheduled, and Auto-Plan rewrites any unlocked payment dated today
 * or later. Included, a trip can take what's scheduled AFTER this month (cost
 * minus payments through this month and locked ones) — this month's own
 * scheduled payment is already counted against the spendable being split.
 */
export function planPayoffAllocation<T extends PlanLike>(
  plans: T[],
  monthKey: string,
  spendableLeft: number,
  opts: { includeAutoPlans?: boolean } = {},
): PlanPayoff<T> {
  const active = activePlanOrder(plans, monthKey);
  const owing = active
    .filter((plan) => opts.includeAutoPlans || !plan.autoPlan)
    .map((plan) => {
      const { totalCost } = planAsOf(plan, monthKey);
      const counted = plan.autoPlan
        ? plan.payments.filter((p) => p.locked || p.date.slice(0, 7) <= monthKey)
        : plan.payments;
      const paid = round2(counted.reduce((s, p) => s + p.amount, 0));
      return { plan, outstanding: round2(totalCost - paid) };
    })
    .filter((p) => p.outstanding > 0);
  const blocked =
    owing.length === 0
      ? active.some((p) => p.autoPlan)
        ? "Auto-Plan has the rest scheduled"
        : plans.some((p) => planAsOf(p, monthKey).totalCost > 0)
          ? "All plans are paid off"
          : "No plan to pay off yet"
      : spendableLeft <= 0
        ? "Nothing left to spend this month"
        : null;
  if (blocked) return { shares: [], total: 0, blocked };

  const shares: PayoffShare<T>[] = [];
  let left = round2(spendableLeft);
  for (const { plan, outstanding } of owing) {
    if (left <= 0) break;
    const amount = round2(Math.min(left, outstanding));
    shares.push({ plan, amount, early: !!plan.autoPlan });
    left = round2(left - amount);
  }
  return {
    shares,
    total: round2(shares.reduce((s, x) => s + x.amount, 0)),
    blocked: null,
  };
}

/** "Portugal", "Portugal + Japan", or "Portugal + 2 more". */
export function payoffPlanNames(shares: PayoffShare<{ name: string }>[]): string {
  const names = shares.map((s) => s.plan.name);
  if (names.length <= 2) return names.join(" + ");
  return `${names[0]} + ${names.length - 1} more`;
}
