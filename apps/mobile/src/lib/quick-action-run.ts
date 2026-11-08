/**
 * Firing a quick action, shared by the dashboard card and the home-screen
 * shortcut route so the two can never disagree about what a tile does — in
 * particular about how much a "pay off the next plan" action actually pays.
 */

import { payoffPlanNames, planPayoffAllocation } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { defaultEntryDate, todayKey } from '@/lib/dates';
import type { QuickAction, Store } from '@/lib/store';

/** What a fired action needs to reverse itself. */
export interface FiredAction {
  message: string;
  undo: () => void;
}

/** How a payoff action would split this month's spendable across the plans
 *  right now — the next plan first, the rest rolling on — and a label for it,
 *  or why it can't fire. Auto-Plan trips count only if the action says so. */
export function payoffTarget(store: Store, spendableLeft: number, action: QuickAction) {
  const payoff = planPayoffAllocation(store.plans, store.monthKey, spendableLeft, {
    includeAutoPlans: action.kind === 'plan_payoff' && !!action.includeAutoPlans,
  });
  return { ...payoff, names: payoffPlanNames(payoff.shares) };
}

export function quickActionLabel(a: QuickAction): string {
  return a.kind === 'expense' ? a.description : 'Pay Off Next Plan';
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

  const { shares, total, names } = payoffTarget(store, spendableLeft, action);
  if (shares.length === 0 || total <= 0) return null;
  // An Auto-Plan trip paid early gets a LOCKED payment, which Auto-Plan counts
  // as paid and never reschedules, and its scheduled payment for this month
  // is locked too — that one is already counted against the spendable being
  // split. Auto-Plan then re-spreads the smaller balance over later months.
  // Undo deletes the new payments and unlocks this month's; Auto-Plan puts
  // the old schedule back.
  const today = todayKey();
  const added: { planId: string; id: string }[] = [];
  const locked: { planId: string; id: string }[] = [];
  for (const { plan, amount, early } of shares) {
    if (early) {
      for (const p of plan.payments) {
        if (p.date.startsWith(store.monthKey) && p.date >= today && !p.locked) {
          store.updatePlanPayment(plan.id, p.id, { locked: true });
          locked.push({ planId: plan.id, id: p.id });
        }
      }
    }
    added.push({
      planId: plan.id,
      id: store.addPlanPayment(plan.id, { date, amount, ...(early ? { locked: true } : {}) }),
    });
  }
  return {
    message: `Paid ${formatCAD(total)} to ${names}`,
    undo: () => {
      for (const { planId, id } of added) store.deletePlanPayment(planId, id);
      for (const { planId, id } of locked) store.updatePlanPayment(planId, id, { locked: false });
    },
  };
}
