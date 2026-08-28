"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2, ArrowUpRight } from "lucide-react";
import { monthSummary, round2 } from "@bankingbook/core";
import { formatCAD, formatPercent } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { StatCard } from "@/components/StatCard";
import { ProgressBar } from "@/components/ProgressBar";
import { DonutChart } from "@/components/charts/DonutChart";
import { BarChart } from "@/components/charts/BarChart";
import { ExpenseModal } from "@/components/ExpenseModal";
import { iconEdit, iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import {
  useStore,
  categoryColor,
  type ExpenseRow,
  type PaymentPlan,
} from "@/lib/store";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** A plan's totals as of `monthKey`: paid-to-date and the month it completes.
 *  Sums are round2'd at each step so a sub-cent float can't make a fully-paid
 *  plan look unpaid (357 + 319.57 = 676.5699999… < 676.57). */
function planAsOf(plan: PaymentPlan, monthKey: string) {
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

export default function Dashboard() {
  const store = useStore();
  const confirm = useConfirm();
  const [editExpense, setEditExpense] = useState<ExpenseRow | null>(null);

  const income = store.monthIncomes.reduce((s, i) => s + i.amount, 0);
  const expenses = store.monthExpenseRows.reduce((s, e) => s + e.amount, 0);
  const percent = store.savingsPercentForMonth;

  const summary = monthSummary({
    income,
    expenses,
    explicitSavings: (income * percent) / 100,
    savingsPercent: percent,
  });

  // category aggregation for the donut
  const byCat = new Map<string, number>();
  for (const r of store.monthExpenseRows)
    byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount);
  const donut = [...byCat.entries()]
    .map(([category, value]) => ({
      label: category,
      value,
      color: categoryColor(store.categories, category),
    }))
    .sort((a, b) => b.value - a.value);

  // Evaluate each plan AS OF the viewed month: show it while it still has a
  // balance that month, and in the month it gets paid off — but not after.
  // Plans with no costs (nothing to pay off) never appear here.
  // Only two are shown, so order decides what the user actually sees: plans
  // being paid *this* month first, then the ones finishing soonest, then the
  // ones whose trip starts soonest. Without this the card showed whatever
  // order the plans happened to hydrate in, so a 2027 trip with nothing paid
  // could bump the plan you're actively paying off.
  const planPriority = (plan: PaymentPlan) => {
    const { completionMonth } = planAsOf(plan, store.monthKey);
    return {
      payingNow: plan.payments.some((p) => p.date.startsWith(store.monthKey))
        ? 0
        : 1,
      completes: completionMonth ?? "9999-12",
      starts: plan.startDate ?? "9999-12-31",
    };
  };
  const visiblePlans = store.plans
    .filter((plan) => {
      const { totalCost, completionMonth } = planAsOf(plan, store.monthKey);
      if (totalCost <= 0) return false;
      return completionMonth === null || store.monthKey <= completionMonth;
    })
    .sort((a, b) => {
      const x = planPriority(a);
      const y = planPriority(b);
      return (
        x.payingNow - y.payingNow ||
        x.completes.localeCompare(y.completes) ||
        x.starts.localeCompare(y.starts) ||
        a.name.localeCompare(b.name)
      );
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {MONTH_NAMES[store.month - 1]} {store.year}
        </h1>
        <p className="text-sm text-gray-500">
          {expenses === 0
            ? "No expenses yet — add one to get started."
            : summary.onTrack
              ? `On track — ${formatCAD(summary.spendableLeft)} left to spend`
              : `Over budget by ${formatCAD(-summary.spendableLeft)}`}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Spendable Left"
          value={formatCAD(summary.spendableLeft)}
          tone={summary.onTrack ? "good" : "bad"}
          sub={`of ${formatCAD(summary.expenseBudget)} budget`}
        />
        <StatCard label="Income" value={formatCAD(income)} tone="info" sub={`${store.monthIncomes.length} sources`} />
        {/* Savings go negative when a month spends past its income — real
            dissaving, and it shouldn't be printed in green. */}
        <StatCard
          label="Saved"
          value={formatCAD(summary.actualSavings)}
          tone={summary.actualSavings >= 0 ? "good" : "bad"}
          sub={`target ${percent}%`}
        />
        <StatCard
          label="Savings Rate"
          value={formatPercent(summary.savingsRate)}
          tone={summary.savingsRate >= 0 ? "good" : "bad"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Income management */}
        <Card
          title="Income"
          action={
            <Link href="/income" className="text-sm font-medium text-amber-600">
              Manage →
            </Link>
          }
        >
          {store.monthIncomes.length === 0 ? (
            <Empty>No income for this month.</Empty>
          ) : (
            <ul className="divide-y divide-gray-100">
              {[...store.monthIncomes]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 3)
                .map((i) => (
                  <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="tabular-nums text-gray-400">{i.date.slice(5)}</span>
                    <span className="flex-1">{i.source}</span>
                    <span className="font-medium tabular-nums">{formatCAD(i.amount)}</span>
                  </li>
                ))}
            </ul>
          )}
        </Card>

        <Card
          title="Payment Plans"
          action={
            <Link href="/plans" className="text-sm font-medium text-amber-600">
              Manage →
            </Link>
          }
        >
          {visiblePlans.length === 0 ? (
            <Empty>No active payment plans.</Empty>
          ) : (
            <ul className="space-y-4">
              {visiblePlans.slice(0, 2).map((plan) => {
                const { totalCost, paidUpTo } = planAsOf(plan, store.monthKey);
                const paidOff = totalCost > 0 && paidUpTo >= totalCost;
                return (
                  <li key={plan.id}>
                    <div className="flex items-center justify-between text-sm">
                      <Link
                        href={`/plans/${plan.id}`}
                        className="group flex items-center gap-1 font-medium hover:text-blue-600"
                      >
                        {plan.name}
                        <ArrowUpRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-blue-600" />
                      </Link>
                      <span className="tabular-nums text-gray-500">
                        {formatCAD(paidUpTo)} / {formatCAD(totalCost)}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar
                        value={paidUpTo}
                        max={totalCost}
                        color={paidOff ? "#10B981" : "#f5b301"}
                      />
                    </div>
                    <div className="mt-1 text-right text-xs text-gray-400">
                      {paidOff ? "Paid off 🎉" : `Remaining ${formatCAD(totalCost - paidUpTo)}`}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Smart Budget Targets teaser: the 3 categories closest to (or over)
          their limit this month. Pro-only — the full view lives at /targets. */}
      {store.isPro && store.smartTargets.targets.some((t) => t.baseline !== null) && (
        <Card
          title="Budget Targets"
          action={
            <Link href="/targets" className="text-sm font-medium text-amber-600">
              View all →
            </Link>
          }
        >
          <ul className="space-y-4">
            {store.smartTargets.targets
              .filter((t) => t.baseline !== null && t.finalTarget > 0)
              .map((t) => {
                const actual = store.monthExpenseRows
                  .filter((r) => r.category === t.category)
                  .reduce((s, r) => s + r.amount, 0);
                return { t, actual, used: actual / t.finalTarget };
              })
              .sort((a, b) => b.used - a.used)
              .slice(0, 3)
              .map(({ t, actual }) => {
                const over = actual > t.finalTarget;
                return (
                  <li key={t.category}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-medium">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            background: categoryColor(store.categories, t.category),
                          }}
                        />
                        {t.category}
                      </span>
                      <span className="tabular-nums text-gray-500">
                        {formatCAD(actual)} / {formatCAD(t.finalTarget)}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar
                        value={actual}
                        max={Math.max(t.finalTarget, actual)}
                        color={over ? "#ef4444" : "#10B981"}
                      />
                    </div>
                  </li>
                );
              })}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Expenses by Category">
          {donut.length === 0 ? (
            <Empty>No expenses this month.</Empty>
          ) : (
            <div className="flex flex-col items-center gap-8">
              <DonutChart data={donut} centerValue={formatCAD(expenses)} centerLabel="spent" />
              <ul className="grid w-full grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 sm:gap-x-12">
                {donut.map((slice) => (
                  <li key={slice.label} className="flex items-center gap-1.5 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
                    <span className="flex-1 truncate text-gray-600">{slice.label}</span>
                    <span className="font-medium tabular-nums">{formatCAD(slice.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <SavingsGoalCard />
          <Card title="Income · Saved · Spent">
            <BarChart
              data={[
                { label: "Income", value: income, color: "#4F86C6" },
                { label: "Saved", value: summary.actualSavings, color: "#2ECC71" },
                { label: "Spent", value: expenses, color: "#E74C3C" },
              ]}
              formatValue={(n) => formatCAD(n)}
            />
          </Card>
        </div>
      </div>

      {/* Recent expenses */}
      <Card
        title="Recent Expenses"
        action={<Link href="/expenses" className="text-sm font-medium text-amber-600">View All →</Link>}
      >
        {store.monthExpenseRows.length === 0 ? (
          <Empty>No expenses this month.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Description</th>
                {/* On phones the category folds under the description instead. */}
                <th className="hidden pb-2 font-medium md:table-cell">Category</th>
                <th className="pb-2 text-right font-medium">Amount</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {store.monthExpenseRows.slice(0, 8).map((e) => (
                <tr key={e.id} className="border-t border-gray-100">
                  <td className="py-2 tabular-nums text-gray-500">{e.date.slice(5)}</td>
                  <td className="py-2">
                    {e.description}
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-400 md:hidden">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: categoryColor(store.categories, e.category) }} />
                      {e.category}
                    </span>
                  </td>
                  <td className="hidden py-2 md:table-cell">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: categoryColor(store.categories, e.category) }} />
                      {e.category}
                    </span>
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums">{formatCAD(e.amount)}</td>
                  <td className="py-2 text-right">
                    <RowActions
                      onEdit={() => setEditExpense(e)}
                      onDelete={async () => {
                        if (
                          await confirm({
                            title: "Delete expense?",
                            message:
                              e.type === "recurring"
                                ? `“${e.description}” is recurring — this removes it from ${MONTH_NAMES[store.month - 1]} onward.`
                                : `“${e.description}” — ${formatCAD(e.amount)}.`,
                          })
                        )
                          store.deleteExpense(e);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {editExpense && <ExpenseModal edit={editExpense} onClose={() => setEditExpense(null)} />}
    </div>
  );
}

function SavingsGoalCard() {
  const store = useStore();
  return (
    <Card title="Savings Goal (This Month)">
      <div className="flex items-center gap-4">
        <input
          type="range"
          min={0}
          max={90}
          step={5}
          value={store.savingsPercentForMonth}
          onChange={(e) => store.setMonthSavingsOverride(Number(e.target.value))}
          className="flex-1 accent-emerald-500"
        />
        {/* min-w (not fixed w) so decimal overrides like 52.27% don't clip. */}
        <span className="min-w-12 shrink-0 whitespace-nowrap text-right text-xl font-semibold tabular-nums text-emerald-600">
          {Number.isInteger(store.savingsPercentForMonth)
            ? store.savingsPercentForMonth
            : store.savingsPercentForMonth.toFixed(2)}
          %
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-gray-400">
        <span>
          {store.hasMonthOverride
            ? "Overriding your default for this month"
            : `Using your ${store.defaultSavingsPercent}% default`}
        </span>
        {store.hasMonthOverride && (
          <button
            onClick={() => store.setMonthSavingsOverride(null)}
            className="font-medium text-amber-600"
          >
            Reset
          </button>
        )}
      </div>
    </Card>
  );
}

function RowActions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <span className="inline-flex gap-1">
      <button onClick={onEdit} className={iconEdit} aria-label="Edit">
        <Pencil className="h-4 w-4" />
      </button>
      <button onClick={onDelete} className={iconDelete} aria-label="Delete">
        <Trash2 className="h-4 w-4" />
      </button>
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-gray-400">{children}</p>;
}
