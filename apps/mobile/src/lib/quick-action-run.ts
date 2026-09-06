/**
 * Firing a quick action, shared by the dashboard card and the home-screen
 * shortcut route so the two can never disagree about what a tile does — in
 * particular about how much a "pay off the next plan" action actually pays.
 */

import { activePlanOrder, planAsOf, round2 } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { defaultEntryDate } from '@/lib/dates';
import type { QuickAction, Store } from '@/lib/store';

/** What a fired action needs to reverse itself. */
export interface FiredAction {
  message: string;
  undo: () => void;
}

/** The plan a payoff action targets right now, plus why it can't fire if it can't. */
export function payoffTarget(store: Store, spendableLeft: number) {
  const plan = activePlanOrder(store.plans, store.monthKey)[0] ?? null;
  const totals = plan ? planAsOf(plan, store.monthKey) : null;
  const outstanding = totals ? round2(totals.totalCost - totals.paidUpTo) : 0;
  const amount = round2(Math.min(spendableLeft, outstanding));
  const blocked = !plan
    ? 'No plan to pay off yet'
    : spendableLeft <= 0
      ? 'Nothing left to spend this month'
      : outstanding <= 0
        ? `${plan.name} is already paid off`
        : null;
  return { plan, outstanding, amount, blocked };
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

  const { plan, amount } = payoffTarget(store, spendableLeft);
  if (!plan || amount <= 0) return null;
  const planId = plan.id;
  const planName = plan.name;
  const id = store.addPlanPayment(planId, { date, amount });
  return {
    message: `Paid ${formatCAD(amount)} to ${planName}`,
    undo: () => store.deletePlanPayment(planId, id),
  };
}
