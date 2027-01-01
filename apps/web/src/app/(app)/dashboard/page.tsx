"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2, ArrowUpRight } from "lucide-react";
import { activePlanOrder, monthSummary, planAsOf, savingsRateInfo } from "@bankingbook/core";
import { colors, formatCAD, formatPercentAccounting } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { InfoTip } from "@/components/InfoTip";
import { StatCard } from "@/components/StatCard";
import { ProgressBar } from "@/components/ProgressBar";
import { DonutWithLegend } from "@/components/charts/DonutWithLegend";
import { BarChart } from "@/components/charts/BarChart";
import { ExpenseModal } from "@/components/ExpenseModal";
import { QuickActionsCard } from "@/components/QuickActionsCard";
import { iconEdit, iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import { todayKey } from "@/lib/dates";
import { useStore, categoryColor, type ExpenseRow } from "@/lib/store";
import { useSharing } from "@/lib/sharing";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function Dashboard() {
  const store = useStore();
  const confirm = useConfirm();
  const [editExpense, setEditExpense] = useState<ExpenseRow | null>(null);
  // A shared book may leave tabs out; their figures read "Hidden" here.
  const { canSee } = useSharing();
  const { readOnly } = store;
  const showIncome = canSee("income");
  const showExpenses = canSee("expenses");
  const showPlans = canSee("plans");
  // Spendable, saved and the rate all need both income and spending.
  const showBudget = showIncome && showExpenses;
  const HIDDEN = "Hidden";

  const income = store.monthIncomes.reduce((s, i) => s + i.amount, 0);
  const expenses = store.monthExpenseRows.reduce((s, e) => s + e.amount, 0);
  const percent = store.savingsPercentForMonth;

  const summary = monthSummary({
    income,
    expenses,
    explicitSavings: (income * percent) / 100,
    savingsPercent: percent,
    investments: store.investmentsFor(store.monthKey),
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

  // Plans still worth showing in the viewed month, most relevant first — only
  // two are rendered, so the order decides what the user actually sees. Shared
  // with the quick actions card, which pays off whichever plan comes first.
  const visiblePlans = activePlanOrder(store.plans, store.monthKey);

  // "Recent" means already happened: scheduled plan payoffs and bills dated
  // later in the month are commitments, not spending that has occurred.
  const today = todayKey();
  const recent = store.monthExpenseRows
    .filter((r) => r.date <= today)
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {MONTH_NAMES[store.month - 1]} {store.year}
        </h1>
        <p className="text-sm text-gray-500">
          {!showBudget
            ? "Some figures are hidden in this shared book."
            : expenses === 0
            ? "No expenses yet - add one to get started."
            : summary.onTrack
              ? `On track - ${formatCAD(summary.spendableLeft)} left to spend`
              : `Over budget by ${formatCAD(summary.overBudgetBy)} - covered from ${
                  summary.fromChequing > 0 ? "chequing" : "this month's savings"
                }`}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* An overage is covered — by this month's savings first, then by
            chequing (what earlier months saved) — so it never reads below $0. */}
        <StatCard
          label="Spendable Left"
          value={showBudget ? formatCAD(summary.spendableShown) : HIDDEN}
          tone={showBudget && summary.onTrack ? "good" : undefined}
          sub={showBudget ? `of ${formatCAD(summary.expenseBudget)} budget` : undefined}
        />
        <StatCard
          label="Income"
          value={showIncome ? formatCAD(income) : HIDDEN}
          tone={showIncome ? "info" : undefined}
          sub={showIncome ? `${store.monthIncomes.length} sources` : undefined}
        />
        {/* A month that spends past its income saved nothing — the rest came
            out of chequing, which the rate still shows as (x)%. */}
        <StatCard
          label="Saved"
          value={showBudget ? formatCAD(summary.savedShown) : HIDDEN}
          tone={!showBudget || summary.fromChequing > 0 ? undefined : "good"}
          sub={
            showBudget
              ? `target ${percent}%` +
                (summary.fromChequing > 0
                  ? ` · ${formatCAD(summary.fromChequing)} from chequing`
                  : "")
              : undefined
          }
        />
        <StatCard
          label="Savings Rate"
          value={showBudget ? formatPercentAccounting(summary.savingsRate) : HIDDEN}
          tone={!showBudget ? undefined : summary.savingsRate >= 0 ? "good" : "bad"}
          info={
            showBudget ? (
              <InfoTip
                label="Savings Rate"
                text={savingsRateInfo(
                  {
                    income,
                    investments: store.investmentsFor(store.monthKey),
                    savingsRate: summary.savingsRate,
                    targetPercent: percent,
                  },
                  formatPercentAccounting,
                )}
              />
            ) : undefined
          }
        />
      </div>

      {!readOnly && <QuickActionsCard spendableLeft={summary.spendableLeft} />}

      {(showIncome || showPlans) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Income management */}
          {showIncome && (
            <Card
              title="Income"
              action={
                <Link href="/income" className="text-sm font-medium text-brand-600">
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
          )}

          {showPlans && (
            <Card
              title="Payment Plans"
              action={
                <Link href="/plans" className="text-sm font-medium text-brand-600">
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
                            color={paidOff ? colors.positive : colors.brand.DEFAULT}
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
          )}
        </div>
      )}

      {(showExpenses || showIncome) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {showExpenses && (
            <Card title="Expenses by Category">
              {donut.length === 0 ? (
                <Empty>No expenses this month.</Empty>
              ) : (
                <DonutWithLegend data={donut} centerValue={formatCAD(expenses)} centerLabel="spent" />
              )}
            </Card>
          )}

          <div className="space-y-6">
            {showIncome && <SavingsGoalCard />}
            {showBudget && (
              <Card title="Income · Saved · Spent">
                <BarChart
                  data={[
                    { label: "Income", value: income, color: colors.income },
                    { label: "Saved", value: summary.savedShown, color: colors.saved },
                    { label: "Spent", value: expenses, color: colors.spent },
                  ]}
                  formatValue={(n) => formatCAD(n)}
                />
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Recent expenses */}
      {showExpenses && (
        <Card
          title="Recent Expenses"
          action={<Link href="/expenses" className="text-sm font-medium text-brand-600">View All →</Link>}
        >
          {recent.length === 0 ? (
            <Empty>No expenses yet this month.</Empty>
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
                {recent.map((e) => (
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
                      {!readOnly && (
                        <RowActions
                          onEdit={() => setEditExpense(e)}
                          onDelete={async () => {
                            if (
                              await confirm({
                                title: "Delete expense?",
                                message:
                                  e.type === "recurring"
                                    ? `“${e.description}” is recurring - this removes it from ${MONTH_NAMES[store.month - 1]} onward.`
                                    : `“${e.description}” - ${formatCAD(e.amount)}.`,
                              })
                            )
                              store.deleteExpense(e);
                          }}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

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
          disabled={store.readOnly}
          aria-label="Savings goal this month"
          value={store.savingsPercentForMonth}
          onChange={(e) => store.setMonthSavingsOverride(Number(e.target.value))}
          className="flex-1 accent-saved"
        />
        {/* min-w (not fixed w) so decimal overrides like 52.27% don't clip. */}
        <span className="min-w-12 shrink-0 whitespace-nowrap text-right text-xl font-semibold tabular-nums text-saved">
          {Number.isInteger(store.savingsPercentForMonth)
            ? store.savingsPercentForMonth
            : store.savingsPercentForMonth.toFixed(2)}
          %
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-gray-400">
        <span>
          {store.hasMonthOverride
            ? `Overriding your ${store.year} goal for this month`
            : `Using your ${store.year} goal of ${store.savingsGoal}%`}
        </span>
        {store.hasMonthOverride && !store.readOnly && (
          <button
            onClick={() => store.setMonthSavingsOverride(null)}
            className="font-medium text-brand-600"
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
