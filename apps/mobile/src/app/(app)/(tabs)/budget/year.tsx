import { Pressable, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { savingsRateInfo } from '@bankingbook/core';
import { colors, formatCAD, formatPercent, formatPercentAccounting } from '@bankingbook/ui';

import { InfoTip } from '@/components/InfoTip';
import { Card, DetailHeader, EmptyText, Grid, Screen, StatCard } from '@/components/ui';
import { DonutChart, BarChart, Legend } from '@/components/charts';
import { CategoryTrendChart } from '@/components/CategoryTrendChart';
import { ExpenseLookup } from '@/components/ExpenseLookup';
import { useStore, categoryColor } from '@/lib/store';
import { useSectionStack } from '@/lib/section-stack';
import { SharedSection } from '@/components/NotSharedScreen';
import { useSharing } from '@/lib/sharing';

/** Hidden when the open shared book doesn't include it. */
export default function Yearly() {
  return (
    <SharedSection tab="yearly" title="Yearly">
      <YearlyScreen />
    </SharedSection>
  );
}

function YearlyScreen() {
  useSectionStack();
  const store = useStore();
  const router = useRouter();
  const { totals, categoryTotals, monthly } = store.yearSummary;
  // A shared book may leave tabs out; their figures read "Hidden" here.
  const { canSee } = useSharing();
  const showIncome = canSee('income');
  const showExpenses = canSee('expenses');
  const showBudget = showIncome && showExpenses;
  const hidden = (show: boolean, text: string) => (show ? text : 'Hidden');

  const isCurrentYear = store.year === new Date().getFullYear();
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

  // Expense rows for the period the screen covers (year-to-date or full year).
  const lastMonth = store.yearToDate && isCurrentYear ? new Date().getMonth() + 1 : 12;
  const lookupRows = store.expenseRowsInRange(
    `${store.year}-01-01`,
    `${store.year}-${String(lastMonth).padStart(2, '0')}-31`,
  );

  return (
    <Screen>
      <DetailHeader title="Yearly" onBack={() => router.back()} hideBackWithSidebar />
      <View className="flex-row items-center justify-between rounded-full border border-gray-200 bg-white px-2 py-1.5">
        <Pressable onPress={() => store.setYear(store.year - 1)} hitSlop={10} className="p-1">
          <Ionicons name="chevron-back" size={20} color={colors.gray[500]} />
        </Pressable>
        <Text className="text-base font-semibold text-gray-900">{store.year} Overview</Text>
        <Pressable onPress={() => store.setYear(store.year + 1)} hitSlop={10} className="p-1">
          <Ionicons name="chevron-forward" size={20} color={colors.gray[500]} />
        </Pressable>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-gray-500">
          {store.yearToDate && isCurrentYear ? 'Year-to-date' : 'Full year'} across{' '}
          {monthly.length} {monthly.length === 1 ? 'month' : 'months'}
        </Text>
        {isCurrentYear ? (
          <View className="flex-row items-center gap-2">
            <Text className="text-sm font-medium text-gray-600">Full Year</Text>
            <Switch
              value={!store.yearToDate}
              onValueChange={(on) => store.setYearToDate(!on)}
              trackColor={{ true: colors.positive, false: colors.gray[200] }}
            />
          </View>
        ) : null}
      </View>

      {monthly.length === 0 ? (
        <Card>
          <EmptyText>No activity recorded for {store.year} yet.</EmptyText>
        </Card>
      ) : (
        <>
          <Grid columns={{ compact: 2, wide: 4 }}>
            <StatCard
              label="Income"
              value={hidden(showIncome, formatCAD(totals.income))}
              tone={showIncome ? 'info' : 'default'}
            />
            <StatCard
              label="Saved"
              value={hidden(showBudget, formatCAD(totals.savings))}
              tone={!showBudget ? 'default' : totals.savings >= 0 ? 'good' : 'bad'}
            />
            <StatCard
              label="Spent"
              value={hidden(showExpenses, formatCAD(totals.expenses))}
              tone={showExpenses ? 'bad' : 'default'}
            />
            <StatCard
              label="Savings Rate"
              value={hidden(showBudget, formatPercentAccounting(savingsRate))}
              tone={!showBudget ? 'default' : savingsRate >= 0 ? 'good' : 'bad'}
              sub={showBudget ? `spent ${formatPercent(expenseRate)}` : undefined}
              info={
                showBudget ? (
                  <InfoTip label="Savings Rate" text={savingsRateInfo(null, formatPercentAccounting)} />
                ) : undefined
              }
            />
          </Grid>

          {showExpenses && (
            <Card title="Expenses by Category">
              {donut.length === 0 ? (
                <EmptyText>No expenses this year.</EmptyText>
              ) : (
                <View className="items-center gap-4">
                  <DonutChart data={donut} centerValue={formatCAD(totals.expenses)} centerLabel="spent" />
                  <Legend data={donut} formatValue={formatCAD} />
                </View>
              )}
            </Card>
          )}

          {showBudget && (
            <Card title="Income · Saved · Spent">
              <BarChart
                data={[
                  { label: 'Income', value: totals.income, color: colors.income },
                  { label: 'Saved', value: totals.savings, color: colors.saved },
                  { label: 'Spent', value: totals.expenses, color: colors.spent },
                ]}
                formatValue={formatCAD}
              />
            </Card>
          )}

          {showExpenses && trendSeries.length > 0 ? (
            <Card title="Spending Trends">
              <CategoryTrendChart
                // Remount when the year or months change so trend picks reset.
                key={`${store.year}-${monthly.length}`}
                months={monthly.map((m) => m.month)}
                series={trendSeries}
              />
            </Card>
          ) : null}

          {showExpenses && (
            <Card title="Expense Lookup">
              <ExpenseLookup key={store.year} rows={lookupRows} />
            </Card>
          )}

          <Card title="Monthly Breakdown">
            {monthly.map((m, i) => (
              <View
                key={m.month}
                className={`flex-row items-center py-2.5 ${
                  i < monthly.length - 1 ? 'border-b border-gray-100' : ''
                }`}
              >
                <View className="flex-1">
                  <Text className="text-sm font-medium text-gray-800">{m.month}</Text>
                  <Text className="text-xs text-gray-400">
                    Income {hidden(showIncome, formatCAD(m.income))}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-sm text-saved">Saved {hidden(showBudget, formatCAD(m.savings))}</Text>
                  <Text className="text-sm text-spent">Spent {hidden(showExpenses, formatCAD(m.expenses))}</Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
