"use client";

import Link from "next/link";
import { Trash2, ArrowUpRight } from "lucide-react";
import { planTotals } from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { ProgressBar } from "@/components/ProgressBar";
import { PlanCosts, PlanPayoffs } from "@/components/PlanItems";
import { iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import { useStore, categoryColor, type PaymentPlan } from "@/lib/store";

// Order plans by lifecycle: unpaid balances first, then no-cost tracking plans
// still ongoing, then paid-off accomplishments, then finished (no unpaid
// expenses and the trip's end date has passed).
function planRank(plan: PaymentPlan, today: string): number {
  const t = planTotals(
    plan.items.map((i) => i.amount),
    plan.payments.map((p) => p.amount),
  );
  const hasCosts = t.totalCost > 0;
  const paidOff = hasCosts && t.totalPaid >= t.totalCost;
  const ended = plan.endDate != null && plan.endDate < today;
  if (hasCosts && !paidOff) return 0; // unpaid
  if (!hasCosts && !ended) return 1; // no unpaid expenses, ongoing
  if (paidOff) return 2; // paid off
  return 3; // no unpaid expenses, end date passed
}

export default function Plans() {
  const store = useStore();
  const today = new Date().toISOString().slice(0, 10);
  const plans = [...store.plans].sort(
    (a, b) => planRank(a, today) - planRank(b, today),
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

      <div className="grid gap-6 lg:grid-cols-2">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} />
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
  const hasCosts = t.totalCost > 0;
  const paidOff = hasCosts && t.totalPaid >= t.totalCost;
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
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className={settled ? "font-medium text-emerald-600" : "text-gray-500"}>
          {!hasCosts
            ? "No Unpaid Expenses 🎉"
            : paidOff
              ? "Paid off 🎉"
              : `${formatCAD(t.totalPaid)} paid · ${formatCAD(t.totalRemaining)} left`}
        </span>
        <span className="font-medium tabular-nums">{formatCAD(t.totalCost)}</span>
      </div>
      <div className="mt-2">
        {hasCosts ? (
          <ProgressBar
            value={t.totalPaid}
            max={t.totalCost}
            color={settled ? "#10B981" : "#f5b301"}
          />
        ) : null}
      </div>

      <PlanCosts plan={plan} variant="subcard" />
      <PlanPayoffs plan={plan} variant="subcard" />
    </Card>
  );
}
