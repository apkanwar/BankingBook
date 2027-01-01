"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { planTotals, round2 } from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { StatCard } from "@/components/StatCard";
import { DonutChart } from "@/components/charts/DonutChart";
import { ExpenseModal } from "@/components/ExpenseModal";
import { PlanCosts, PlanPayoffs } from "@/components/PlanItems";
import { iconEdit } from "@/components/Modal";
import { useStore, categoryColor, type ExpenseRow } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { DateInput } from "@/components/DateInput";

export default function PlanDetail() {
  const params = useParams<{ id: string }>();
  const store = useStore();
  const [editExpense, setEditExpense] = useState<ExpenseRow | null>(null);

  const plan = store.plans.find((p) => p.id === params.id);
  const router = useRouter();
  // Not in this book (switched books, or it was deleted): back to the list.
  const missing = !store.loading && !plan;
  useEffect(() => {
    if (missing) router.replace("/plans");
  }, [missing, router]);

  if (store.loading) {
    return <p className="py-10 text-center text-sm text-gray-400">Loading…</p>;
  }
  if (!plan) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Card>
          <p className="py-8 text-center text-sm text-gray-400">
            This plan no longer exists.
          </p>
        </Card>
      </div>
    );
  }

  const hasTrip = !!(plan.startDate && plan.endDate);

  // In-range expenses pulled from the user's existing entries. One-time spends
  // count toward the trip by default; recurring charges (rent, subscriptions)
  // don't — but either can be flipped per row. Rows stay visible regardless.
  const tripRows = hasTrip
    ? store.expenseRowsInRange(plan.startDate!, plan.endDate!)
    : [];
  const defaultIncluded = (r: ExpenseRow) => r.type === "one_time";
  const isOverridden = (id: string) => plan.tripOverrideIds.includes(id);
  const isIncluded = (r: ExpenseRow) =>
    isOverridden(r.id) ? !defaultIncluded(r) : defaultIncluded(r);
  const includedTripRows = tripRows.filter(isIncluded);

  const costsTotal = plan.items.reduce((s, i) => s + i.amount, 0);
  const tripSpending = includedTripRows.reduce((s, r) => s + r.amount, 0);
  const realCost = costsTotal + tripSpending;
  // Only payments dated up to today count as paid — future-dated (scheduled)
  // payoffs are commitments, not payments made. Both sides are round2'd via
  // planTotals so a sub-cent float can't keep a settled plan from settling.
  const today = todayKey();
  const paid = planTotals(
    [],
    plan.payments.filter((p) => p.date <= today).map((p) => p.amount),
  ).totalPaid;
  const scheduled = planTotals(
    [],
    plan.payments.filter((p) => p.date > today).map((p) => p.amount),
  ).totalPaid;
  const paidOff = costsTotal > 0 && paid >= round2(costsTotal);

  // Category breakdown across the real cost: plan cost items + included trip
  // expenses, grouped by category.
  const byCat = new Map<string, number>();
  const addCat = (cat: string, amt: number) => {
    const key = cat || "Uncategorized";
    byCat.set(key, (byCat.get(key) ?? 0) + amt);
  };
  for (const i of plan.items) addCat(i.category, i.amount);
  for (const r of includedTripRows) addCat(r.category, r.amount);
  const donut = [...byCat.entries()]
    .map(([category, value]) => ({
      label: category,
      value,
      color: categoryColor(store.categories, category),
    }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-6">
      <BackLink />

      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ background: categoryColor(store.categories, plan.category) }}
            />
            <h1 className="text-2xl font-bold tracking-tight">{plan.name}</h1>
          </div>
          <p className="text-sm text-gray-500">{plan.category}</p>
        </div>
      </div>

      {/* Trip window editor */}
      <Card title="Trip Dates">
        <p className="mb-3 text-xs text-gray-500">
          Set a date range and the one-time expenses you logged during it count
          toward this plan’s real cost - no need to re-enter anything. Recurring
          charges stay off by default; tick any that were part of the trip below.
        </p>
        {!store.readOnly && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-500">From</span>
              <DateInput
                value={plan.startDate ?? ""}
                max={plan.endDate ?? undefined}
                onChange={(v) => store.setPlanDates(plan.id, v || null, plan.endDate)}
                placeholder="Not set"
                clearable
                className="min-w-36 rounded-full border border-gray-200 px-4 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-500">To</span>
              <DateInput
                value={plan.endDate ?? ""}
                min={plan.startDate ?? undefined}
                onChange={(v) => store.setPlanDates(plan.id, plan.startDate, v || null)}
                placeholder="Not set"
                clearable
                className="min-w-36 rounded-full border border-gray-200 px-4 py-2 text-sm"
              />
            </label>
            {hasTrip && (
              <button
                onClick={() => store.setPlanDates(plan.id, null, null)}
                className="rounded-full px-3 py-2 text-sm font-medium text-gray-500 hover:bg-brand-100"
              >
                Clear
              </button>
            )}
          </div>
        )}
        {store.readOnly && (
          <p className="text-sm text-gray-700">
            {hasTrip ? `${plan.startDate} to ${plan.endDate}` : "No trip dates set."}
          </p>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Costs" value={formatCAD(costsTotal)} sub={`${plan.items.length} items`} />
        <StatCard
          label="Trip Spending"
          value={formatCAD(tripSpending)}
          sub={hasTrip ? `${includedTripRows.length} expenses` : "set dates to pull"}
          tone="info"
        />
        <StatCard label="Real Cost" value={formatCAD(realCost)} tone="brand" />
        <StatCard
          label="Paid Off"
          value={formatCAD(paid)}
          sub={
            paidOff
              ? "Fully paid 🎉"
              : scheduled > 0
                ? `of ${formatCAD(costsTotal)} · ${formatCAD(scheduled)} scheduled`
                : `of ${formatCAD(costsTotal)}`
          }
          tone={paidOff ? "good" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Real Cost by Category">
          {donut.length === 0 ? (
            <Empty>Add costs or set trip dates to see a breakdown.</Empty>
          ) : (
            <div className="flex flex-col items-center gap-8">
              <DonutChart data={donut} centerValue={formatCAD(realCost)} centerLabel="real cost" />
              <ul className="grid w-full grid-cols-2 gap-x-12 gap-y-1.5">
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
          <PlanCosts plan={plan} />
          <PlanPayoffs plan={plan} />
        </div>
      </div>

      {/* Trip expenses pulled from the user's logged spending */}
      {hasTrip && (
        <Card title="Trip Expenses">
          {tripRows.length === 0 ? (
            <Empty>No expenses logged between these dates.</Empty>
          ) : (
            // Wider than a phone: the table scrolls, not the page.
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                    <th className="pb-2 font-medium">Include</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 font-medium">Description</th>
                    <th className="pb-2 font-medium">Category</th>
                    <th className="pb-2 text-right font-medium">Amount</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {tripRows.map((r) => {
                    const included = isIncluded(r);
                    return (
                      <tr
                        key={r.id}
                        className={`border-t border-gray-100 ${included ? "" : "text-gray-400"}`}
                      >
                        <td className="py-2">
                          <input
                            type="checkbox"
                            checked={included}
                            onChange={(e) =>
                              store.setTripExpenseOverride(
                                plan.id,
                                r.id,
                                e.target.checked !== defaultIncluded(r),
                              )
                            }
                            className="h-4 w-4 accent-brand-500"
                            disabled={store.readOnly}
                            aria-label="Include in trip"
                          />
                        </td>
                        <td className="py-2 tabular-nums text-gray-500">{r.date.slice(5)}</td>
                        <td className={`py-2 ${included ? "" : "line-through"}`}>{r.description}</td>
                        <td className="py-2">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ background: categoryColor(store.categories, r.category) }}
                            />
                            {r.category}
                          </span>
                        </td>
                        <td className={`py-2 text-right font-medium tabular-nums ${included ? "" : "line-through"}`}>
                          {formatCAD(r.amount)}
                        </td>
                        <td className="py-2 text-right">
                          {!store.readOnly && (
                            <button
                              onClick={() => setEditExpense(r)}
                              className={iconEdit}
                              aria-label="Edit expense"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {editExpense && <ExpenseModal edit={editExpense} onClose={() => setEditExpense(null)} />}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/plans"
      className="inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-brand-600"
    >
      <ArrowLeft className="h-4 w-4" />
      Payment Plans
    </Link>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-gray-400">{children}</p>;
}
