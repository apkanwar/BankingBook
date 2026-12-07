"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Trash2, ArrowUpRight } from "lucide-react";
import { planTotals, round2 } from "@bankingbook/core";
import { colors, formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { ProgressBar } from "@/components/ProgressBar";
import { Toggle } from "@/components/Toggle";
import { PlanCosts, PlanPayoffs } from "@/components/PlanItems";
import { iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import { useStore, categoryColor, type PaymentPlan } from "@/lib/store";

// A plan is only "paid off" once payments dated up to today cover the cost —
// future-dated (scheduled) payoffs are commitments, not payments made.
// Goes through planTotals so this is rounded exactly like totalCost is:
// comparing a raw sum against a round2'd total fails by a sub-cent float
// (357 + 319.57 = 676.5699999… < 676.57) and a settled plan never settles.
function paidToDate(plan: PaymentPlan, today: string): number {
  return planTotals(
    [],
    plan.payments.filter((p) => p.date <= today).map((p) => p.amount),
  ).totalPaid;
}

/**
 * When a plan actually happens: its trip start if it has one, otherwise the
 * first payoff on the books. Orders plans within a lifecycle rank so a 2027
 * trip with nothing scheduled sits below one being paid off this year.
 * Plans with neither a date nor a payoff sort last.
 */
function planDate(plan: PaymentPlan): string {
  if (plan.startDate) return plan.startDate;
  let first: string | null = null;
  for (const p of plan.payments) if (first === null || p.date < first) first = p.date;
  return first ?? "9999-12-31";
}

// Order plans by lifecycle: unpaid balances first, then no-cost tracking plans
// still ongoing, then paid-off accomplishments, then finished (no unpaid
// expenses and the trip's end date has passed). Within a rank, by date.
function planRank(plan: PaymentPlan, today: string): number {
  const t = planTotals(
    plan.items.map((i) => i.amount),
    plan.payments.map((p) => p.amount),
  );
  const hasCosts = t.totalCost > 0;
  const paidOff = hasCosts && paidToDate(plan, today) >= t.totalCost;
  const ended = plan.endDate != null && plan.endDate < today;
  if (hasCosts && !paidOff) return 0; // unpaid
  if (!hasCosts && !ended) return 1; // no unpaid expenses, ongoing
  if (paidOff) return 2; // paid off
  return 3; // no unpaid expenses, end date passed
}

/**
 * Rough rendered height of a plan card. Estimated from row counts rather than
 * measured, so placement is deterministic and needs no layout pass — it only
 * decides which column a card goes in, so being a little off is harmless.
 */
function estimateHeight(plan: PaymentPlan, today: string): number {
  const t = planTotals(
    plan.items.map((i) => i.amount),
    plan.payments.map((p) => p.amount),
  );
  const hasCosts = t.totalCost > 0;
  const showsAutoPlan = hasCosts && paidToDate(plan, today) < t.totalCost;
  const HEADER = 120; // title, category, totals line, progress bar
  const SECTION = 118; // section chrome + inline add form
  const ROW = 34; // one cost / payoff line
  return (
    HEADER +
    (showsAutoPlan ? 78 : 0) +
    SECTION * 2 +
    ROW * (plan.items.length + plan.payments.length)
  );
}

/**
 * Masonry placement: walk the plans in order and drop each into whichever
 * column is currently shortest. Starts out row-major (first card left, second
 * right) but keeps the columns level, so a tall card on one side doesn't
 * leave the other side stranded with empty space.
 */
function balanceIntoColumns(
  plans: PaymentPlan[],
  count: number,
  today: string,
): PaymentPlan[][] {
  const cols: PaymentPlan[][] = Array.from({ length: count }, () => []);
  const heights = new Array<number>(count).fill(0);
  for (const plan of plans) {
    let target = 0;
    for (let i = 1; i < count; i++)
      if (heights[i]! < heights[target]!) target = i;
    cols[target]!.push(plan);
    heights[target] = heights[target]! + estimateHeight(plan, today);
  }
  return cols;
}

/** Matches the `lg:` breakpoint. useSyncExternalStore (not an effect) so
 *  there's no cascading setState and SSR renders the single-column layout. */
function useColumnCount() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => (window.matchMedia("(min-width: 1024px)").matches ? 2 : 1),
    () => 1,
  );
}

export default function Plans() {
  const store = useStore();
  const columnCount = useColumnCount();
  const today = new Date().toISOString().slice(0, 10);
  const plans = [...store.plans].sort(
    (a, b) =>
      planRank(a, today) - planRank(b, today) ||
      planDate(a).localeCompare(planDate(b)) ||
      a.name.localeCompare(b.name),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payment Plans</h1>
        <p className="text-sm text-gray-500">
          Split big purchases across months. Each payoff lands in that month’s budget.
        </p>
      </div>

      {store.plans.length === 0 && (
        <Card>
          <p className="py-8 text-center text-sm text-gray-400">
            No payment plans yet. Create one for a big upcoming purchase.
          </p>
        </Card>
      )}

      {/* Collage, not a grid: cards vary a lot in height (costs + payoffs
          lists), and grid rows would stretch every card to the tallest in the
          row. Cards go into explicit columns rather than using CSS `columns`,
          which fills top-to-bottom per column — that would read the priority
          sort down the left side instead of across the top. */}
      <div className="flex flex-col gap-6 lg:flex-row">
        {balanceIntoColumns(plans, columnCount, today).map((col, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col gap-6">
            {col.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function PlanCard({ plan }: { plan: PaymentPlan }) {
  const store = useStore();
  const confirm = useConfirm();
  const t = planTotals(
    plan.items.map((i) => i.amount),
    plan.payments.map((p) => p.amount),
  );
  const today = new Date().toISOString().slice(0, 10);
  const paid = paidToDate(plan, today);
  const scheduled = round2(t.totalPaid - paid); // future-dated payoffs
  const hasCosts = t.totalCost > 0;
  const paidOff = hasCosts && paid >= t.totalCost;
  const settled = !hasCosts || paidOff;

  return (
    <Card>
      <div className="mb-3 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: categoryColor(store.categories, plan.category) }} />
            <Link
              href={`/plans/${plan.id}`}
              className="group flex items-center gap-1 text-base font-semibold hover:text-blue-600"
            >
              {plan.name}
              <ArrowUpRight className="h-4 w-4 text-gray-300 group-hover:text-blue-600" />
            </Link>
          </div>
          <div className="text-xs text-gray-400">{plan.category}</div>
        </div>
        {!store.readOnly && (
          <button
            onClick={async () => {
              if (
                await confirm({
                  title: "Delete plan?",
                  message: `“${plan.name}” and all its costs and payoffs will be removed.`,
                })
              )
                store.deletePlan(plan.id);
            }}
            className={iconDelete}
            aria-label="Delete plan"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className={settled ? "font-medium text-emerald-600" : "text-gray-500"}>
          {!hasCosts
            ? "No Unpaid Expenses 🎉"
            : paidOff
              ? "Paid off 🎉"
              : `${formatCAD(paid)} paid` +
                (scheduled > 0 ? ` · ${formatCAD(scheduled)} scheduled` : "") +
                (t.totalRemaining > 0
                  ? ` · ${formatCAD(t.totalRemaining)} left`
                  : "")}
        </span>
        <span className="font-medium tabular-nums">{formatCAD(t.totalCost)}</span>
      </div>
      <div className="mt-2">
        {hasCosts ? (
          <ProgressBar
            value={paid}
            max={t.totalCost}
            color={settled ? colors.positive : colors.brand.DEFAULT}
          />
        ) : null}
      </div>

      {/* Auto-Plan: schedules the balance as end-of-month payoffs through
          December; turning it off removes the upcoming payoffs. Hidden once
          there's nothing left to spread (no costs, or fully paid). */}
      {hasCosts && !paidOff && !store.readOnly && (
        <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
          {/* Toggle on the title row, description underneath: the text changes
              length when toggled, so the switch must not be centred on it. */}
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-900">
              Auto-Plan Mode
            </div>
            <Toggle
              checked={plan.autoPlan}
              onChange={(v) => store.setPlanAutoPlan(plan.id, v)}
              label={`Auto-Plan ${plan.name}`}
            />
          </div>
          <div className="mt-1 text-xs text-gray-400">
            {plan.autoPlan
              ? `${formatCAD(scheduled)} scheduled through December - re-spread automatically as you log expenses`
              : "Spread the balance over end-of-month payoffs until December, adjusting as you spend"}
          </div>
        </div>
      )}

      <PlanCosts plan={plan} variant="subcard" />
      <PlanPayoffs plan={plan} variant="subcard" />
    </Card>
  );
}
