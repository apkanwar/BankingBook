/**
 * Firing a quick action, shared by the dashboard card and the home-screen
 * shortcut route so the two can never disagree about what a tile does — in
 * particular about how much a "pay off the next plan" action actually pays.
 */

import { payoffPlanNames, planPayoffAllocation } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { defaultEntryDate } from '@/lib/dates';
import type { QuickAction, Store } from '@/lib/store';

/** What a fired action needs to reverse itself. */
export interface FiredAction {
  message: string;
  undo: () => void;
}

/** How a payoff action would split this month's spendable across the plans
 *  right now — the next plan first, the rest rolling on — and a label for it,
 *  or why it can't fire. */
export function payoffTarget(store: Store, spendableLeft: number) {
  const payoff = planPayoffAllocation(store.plans, store.monthKey, spendableLeft);
  return { ...payoff, names: payoffPlanNames(payoff.shares) };
}

export function quickActionLabel(a: QuickAction): string {
  return a.kind === 'expense' ? a.description : 'Pay off next plan';
}

/**
 * Writes the action and returns how to undo it, or null when it can't fire
 * (no plan to pay, nothing left to spend). Both writes are optimistic-local +
 * fire-and-forget persist, so the undo is just the matching delete.
 */
export function runQuickAction(
  store: Store,
  action: QuickAction,
  spendableLeft: number,
): FiredAction | null {
  const date = defaultEntryDate(store.monthKey);

  if (action.kind === 'expense') {
    store.addCategory(action.category);
    store.addDescription(action.description);
    const id = store.addExpense({
      type: 'one_time',
      date,
      amount: action.amount,
      category: action.category,
      description: action.description,
    });
    return {
      message: `Added “${action.description}” ${formatCAD(action.amount)}`,
      undo: () =>
        store.deleteExpense({
          id,
          date,
          category: action.category,
          description: action.description,
          amount: action.amount,
          type: 'one_time',
        }),
    };
  }

  const { shares, total, names } = payoffTarget(store, spendableLeft);
  if (shares.length === 0 || total <= 0) return null;
  const paid = shares.map(({ plan, amount }) => ({
    planId: plan.id,
    id: store.addPlanPayment(plan.id, { date, amount }),
  }));
  return {
    message: `Paid ${formatCAD(total)} to ${names}`,
    undo: () => paid.forEach(({ planId, id }) => store.deletePlanPayment(planId, id)),
  };
}
