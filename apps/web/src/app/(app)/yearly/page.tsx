"use client";

import { colors, formatCAD, formatPercent } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { StatCard } from "@/components/StatCard";
import { DonutChart } from "@/components/charts/DonutChart";
import { BarChart } from "@/components/charts/BarChart";
import { CategoryTrendChart } from "@/components/charts/CategoryTrendChart";
import { Toggle } from "@/components/Toggle";
import { ExpenseLookup } from "@/components/ExpenseLookup";
import { Masonry } from "@/components/Masonry";
import { useStore, categoryColor } from "@/lib/store";

export default function Yearly() {
  const store = useStore();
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
            <StatCard label="Income" value={formatCAD(totals.income)} tone="info" />
            <StatCard label="Saved" value={formatCAD(totals.savings)} tone="good" />
            <StatCard label="Spent" value={formatCAD(totals.expenses)} tone="bad" />
            <StatCard
              label="Savings Rate"
              value={formatPercent(savingsRate)}
              tone="good"
              sub={`spent ${formatPercent(expenseRate)}`}
            />
          </div>

          {/* A collage, not rows: each card drops into the shorter column and
              re-packs as cards grow or shrink (lookup ticks, Full Year View). */}
          <Masonry>
            <Card key="category" title="Expenses by Category (Year)">
              {donut.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-400">
                  No expenses this year.
                </p>
              ) : (
                // Donut (fixed 220px) + legend don't fit side by side in a
                // phone-width card — stack them below sm.
                <div className="flex flex-col items-center gap-6 sm:flex-row">
                  <DonutChart
                    data={donut}
                    centerValue={formatCAD(totalExpenses)}
                    centerLabel="spent"
                  />
                  <ul className="w-full space-y-1 text-sm sm:w-auto sm:flex-1">
                    {donut.map((slice) => (
                      <li key={slice.label} className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: slice.color }}
                        />
                        <span className="flex-1 truncate text-gray-600">
                          {slice.label}
                        </span>
                        <span className="w-20 text-right font-medium tabular-nums">
                          {formatCAD(slice.value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>

            <Card key="totals" title="Income · Saved · Spent (Year)">
              <BarChart
                data={[
                  { label: "Income", value: totals.income, color: colors.chart.income },
                  { label: "Saved", value: totals.savings, color: colors.chart.saved },
                  { label: "Spent", value: totals.expenses, color: colors.chart.spent },
                ]}
                formatValue={(n) => formatCAD(n)}
              />
            </Card>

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

            <Card key="lookup" title="Expense Lookup">
              <ExpenseLookup key={store.year} rows={lookupRows} />
            </Card>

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
                        {formatCAD(m.income)}
                      </td>
                      <td className="py-2 text-right tabular-nums text-emerald-600">
                        {formatCAD(m.savings)}
                      </td>
                      <td className="py-2 text-right tabular-nums text-red-500">
                        {formatCAD(m.expenses)}
                      </td>
                      <td className="hidden py-2 text-right tabular-nums text-gray-500 sm:table-cell">
                        {formatPercent(m.income ? (m.savings / m.income) * 100 : 0)}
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
