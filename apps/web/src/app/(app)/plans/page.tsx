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

export default function Plans() {
  const store = useStore();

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

      <div className="gap-6 lg:columns-2">
        {store.plans.map((plan) => (
          <div key={plan.id} className="mb-6 break-inside-avoid">
            <PlanCard plan={plan} />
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
