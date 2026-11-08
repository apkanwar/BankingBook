import type { PayoffShare } from "@bankingbook/core";

import { todayKey } from "@/lib/dates";
import type { PaymentPlan, Store } from "@/lib/store";

/**
 * Writes a quick payoff's payments and returns how to undo them.
 *
 * An Auto-Plan trip paid early gets a LOCKED payment, which Auto-Plan counts
 * as paid and never reschedules, and its scheduled payment for this month is
 * locked too — that one is already counted against the spendable being split,
 * so it has to stay put. Auto-Plan then re-spreads the smaller balance over
 * the months after. Undo deletes the new payments and unlocks this month's,
 * and Auto-Plan puts the old schedule back.
 */
export function applyPlanPayoff(
  store: Store,
  shares: PayoffShare<PaymentPlan>[],
  date: string,
  monthKey: string,
): () => void {
  const today = todayKey();
  const added: { planId: string; id: string }[] = [];
  const locked: { planId: string; id: string }[] = [];
  for (const { plan, amount, early } of shares) {
    if (early) {
      for (const p of plan.payments) {
        if (p.date.startsWith(monthKey) && p.date >= today && !p.locked) {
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
  return () => {
    for (const { planId, id } of added) store.deletePlanPayment(planId, id);
    for (const { planId, id } of locked)
      store.updatePlanPayment(planId, id, { locked: false });
  };
}
