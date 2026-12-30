"use client";

import { savingsRateInfo } from "@bankingbook/core";
import { colors, formatCAD, formatPercent, formatPercentAccounting } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { InfoTip } from "@/components/InfoTip";
import { StatCard } from "@/components/StatCard";
import { DonutWithLegend } from "@/components/charts/DonutWithLegend";
import { BarChart } from "@/components/charts/BarChart";
import { CategoryTrendChart } from "@/components/charts/CategoryTrendChart";
import { Toggle } from "@/components/Toggle";
import { ExpenseLookup } from "@/components/ExpenseLookup";
import { Masonry } from "@/components/Masonry";
import { useStore, categoryColor } from "@/lib/store";
import { useSharing } from "@/lib/sharing";

export default function Yearly() {
  const store = useStore();
  // A shared book may leave tabs out; their figures read "Hidden" here.
  const { canSee } = useSharing();
  const showIncome = canSee("income");
  const showExpenses = canSee("expenses");
  const showBudget = showIncome && showExpenses;
  const hidden = (show: boolean, text: string) => (show ? text : "Hidden");
  const { totals, categoryTotals, monthly } = store.yearSummary;

  const totalExpenses = totals.expenses;
  const savingsRate = totals.income ? (totals.savings / totals.income) * 100 : 0;
  const expenseRate = totals.income ? (totals.expenses / totals.income) * 100 : 0;

  const donut = categoryTotals.map((c) => ({
    label: c.category,
    value: c.total,
    color: categoryColor(store.categories, c.category),
  }));

  const trendSeries = categoryTotals.map((c) => ({
    category: c.category,
    color: categoryColor(store.categories, c.category),
    values: monthly.map((m) => m.byCategory[c.category] ?? 0),
  }));

  const isCurrentYear = store.year === new Date().getFullYear();

  // Expense rows for the period the page covers (year-to-date or full year).
  const lastMonth = store.yearToDate && isCurrentYear ? new Date().getMonth() + 1 : 12;
  const lookupRows = store.expenseRowsInRange(
    `${store.year}-01-01`,
    `${store.year}-${String(lastMonth).padStart(2, "0")}-31`,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {store.year} Overview
          </h1>
          <p className="text-sm text-gray-500">
            {store.yearToDate && isCurrentYear ? "Year-to-date" : "Full year"}{" "}
            across {monthly.length}{" "}
            {monthly.length === 1 ? "month" : "months"}
          </p>
        </div>

        {isCurrentYear && (
          <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
            Full Year View
            <Toggle
              checked={!store.yearToDate}
              onChange={(v) => store.setYearToDate(!v)}
              label="Full year view"
            />
          </div>
        )}
      </div>

      {monthly.length === 0 ? (
        <Card>
          <p className="py-10 text-center text-sm text-gray-400">
            No activity recorded for {store.year} yet.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Income"
              value={hidden(showIncome, formatCAD(totals.income))}
              tone={showIncome ? "info" : undefined}
            />
            <StatCard
              label="Saved"
              value={hidden(showBudget, formatCAD(totals.savings))}
              tone={!showBudget ? undefined : totals.savings >= 0 ? "good" : "bad"}
            />
            <StatCard
              label="Spent"
              value={hidden(showExpenses, formatCAD(totals.expenses))}
              tone={showExpenses ? "bad" : undefined}
            />
            <StatCard
              label="Savings Rate"
              value={hidden(showBudget, formatPercentAccounting(savingsRate))}
              tone={!showBudget ? undefined : savingsRate >= 0 ? "good" : "bad"}
              sub={showBudget ? `spent ${formatPercent(expenseRate)}` : undefined}
              info={
                showBudget ? (
                  <InfoTip label="Savings Rate" text={savingsRateInfo(null, formatPercentAccounting)} />
                ) : undefined
              }
            />
          </div>

          {/* A collage, not rows: each card drops into the shorter column and
              re-packs as cards grow or shrink (lookup ticks, Full Year View). */}
          <Masonry>
            {showExpenses && (
              <Card key="category" title="Expenses by Category (Year)">
                {donut.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-400">
                    No expenses this year.
                  </p>
                ) : (
                  <DonutWithLegend
                    data={donut}
                    centerValue={formatCAD(totalExpenses)}
                    centerLabel="spent"
                  />
                )}
              </Card>
            )}

            {showBudget && (
              <Card key="totals" title="Income · Saved · Spent (Year)">
                <BarChart
                  data={[
                    { label: "Income", value: totals.income, color: colors.income },
                    { label: "Saved", value: totals.savings, color: colors.saved },
                    { label: "Spent", value: totals.expenses, color: colors.spent },
                  ]}
                  formatValue={(n) => formatCAD(n)}
                />
              </Card>
            )}

            {showExpenses && (
              <Card key="trends" title="Spending Trends">
                {trendSeries.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-400">
                    No expenses this year.
                  </p>
                ) : (
                  <CategoryTrendChart
                    // Remount when the year or months change so trend picks reset.
                    key={`${store.year}-${monthly.length}`}
                    months={monthly.map((m) => m.month)}
                    series={trendSeries}
                  />
                )}
              </Card>
            )}

            {showExpenses && (
              <Card key="lookup" title="Expense Lookup">
                <ExpenseLookup key={store.year} rows={lookupRows} />
              </Card>
            )}

            <Card key="monthly" title="Monthly Breakdown">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                    <th className="pb-2 font-medium">Month</th>
                    <th className="pb-2 text-right font-medium">Income</th>
                    <th className="pb-2 text-right font-medium">Saved</th>
                    <th className="pb-2 text-right font-medium">Spent</th>
                    {/* Derivative of Saved/Income — not worth a column on phones. */}
                    <th className="hidden pb-2 text-right font-medium sm:table-cell">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {monthly.map((m) => (
                    <tr key={m.month} className="border-t border-gray-100">
                      <td className="py-2 font-medium">{m.month}</td>
                      <td className="py-2 text-right tabular-nums">
                        {hidden(showIncome, formatCAD(m.income))}
                      </td>
                      <td className="py-2 text-right tabular-nums text-saved">
                        {hidden(showBudget, formatCAD(m.savings))}
                      </td>
                      <td className="py-2 text-right tabular-nums text-spent">
                        {hidden(showExpenses, formatCAD(m.expenses))}
                      </td>
                      <td className="hidden py-2 text-right tabular-nums text-gray-500 sm:table-cell">
                        {hidden(
                          showBudget,
                          formatPercentAccounting(m.income ? (m.savings / m.income) * 100 : 0),
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </Masonry>
        </>
      )}
    </div>
  );
}
