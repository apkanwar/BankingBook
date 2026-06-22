import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { monthSummary } from '@budgetbee/core';
import { formatCAD, formatPercent } from '@budgetbee/ui';

import { Card, EmptyText, ProgressBar, Screen, StatCard } from '@/components/ui';
import { DonutChart, BarChart, Legend } from '@/components/charts';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { NotificationsBell } from '@/components/NotificationsBell';
import { useStore, categoryColor, type PaymentPlan } from '@/lib/store';

/** A plan's totals as of `monthKey`: paid-to-date and the month it completes. */
function planAsOf(plan: PaymentPlan, monthKey: string) {
  const totalCost = plan.items.reduce((s, i) => s + i.amount, 0);
  const sorted = [...plan.payments].sort((a, b) => a.date.localeCompare(b.date));
  let cum = 0;
  let completionMonth: string | null = null;
  for (const p of sorted) {
    cum += p.amount;
    if (completionMonth === null && totalCost > 0 && cum >= totalCost) {
      completionMonth = p.date.slice(0, 7);
    }
  }
  const paidUpTo = sorted
    .filter((p) => p.date.slice(0, 7) <= monthKey)
    .reduce((s, p) => s + p.amount, 0);
  return { totalCost, paidUpTo, completionMonth };
}

export default function Dashboard() {
  const store = useStore();

  if (store.loading) {
    return (
      <Screen>
        <Text className="py-10 text-center text-gray-400">Loading…</Text>
      </Screen>
    );
  }

  const income = store.monthIncomes.reduce((s, i) => s + i.amount, 0);
  const expenses = store.monthExpenseRows.reduce((s, e) => s + e.amount, 0);
  const percent = store.savingsPercentForMonth;
  const summary = monthSummary({
    income,
    expenses,
    explicitSavings: (income * percent) / 100,
    savingsPercent: percent,
  });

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

  const visiblePlans = store.plans.filter((plan) => {
    const { completionMonth } = planAsOf(plan, store.monthKey);
    return completionMonth === null || store.monthKey <= completionMonth;
  });

  const recent = store.monthExpenseRows.slice(0, 8);

  return (
    <Screen>
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <MonthSwitcher />
        </View>
        <NotificationsBell />
      </View>

      <Text className="text-sm text-gray-500">
        {expenses === 0
          ? 'No expenses yet — add one to get started.'
          : summary.onTrack
            ? `On track — ${formatCAD(summary.spendableLeft)} left to spend`
            : `Over budget by ${formatCAD(-summary.spendableLeft)}`}
      </Text>

      <View className="flex-row gap-4">
        <StatCard
          label="Spendable Left"
          value={formatCAD(summary.spendableLeft)}
          tone={summary.onTrack ? 'good' : 'bad'}
          sub={`of ${formatCAD(summary.expenseBudget)}`}
        />
        <StatCard label="Income" value={formatCAD(income)} tone="info" />
      </View>
      <View className="flex-row gap-4">
        <StatCard label="Saved" value={formatCAD(summary.actualSavings)} tone="good" sub={`target ${percent}%`} />
        <StatCard label="Savings Rate" value={formatPercent(summary.savingsRate)} tone="good" />
      </View>

      <SavingsControl />

      <Card title="Spending by Category">
        {donut.length === 0 ? (
          <EmptyText>No expenses this month.</EmptyText>
        ) : (
          <View className="items-center gap-4">
            <DonutChart data={donut} centerValue={formatCAD(expenses)} centerLabel="spent" />
            <Legend data={donut} formatValue={formatCAD} />
          </View>
        )}
      </Card>

      {income > 0 || expenses > 0 ? (
        <Card title="Income · Saved · Spent">
          <BarChart
            data={[
              { label: 'Income', value: income, color: '#4F86C6' },
              { label: 'Saved', value: summary.actualSavings, color: '#2ECC71' },
              { label: 'Spent', value: expenses, color: '#E74C3C' },
            ]}
            formatValue={formatCAD}
          />
        </Card>
      ) : null}

      <Card title="Payment Plans">
        {visiblePlans.length === 0 ? (
          <EmptyText>No active payment plans.</EmptyText>
        ) : (
          <View className="gap-3">
            {visiblePlans.map((plan) => {
              const { totalCost, paidUpTo } = planAsOf(plan, store.monthKey);
              const paidOff = totalCost > 0 && paidUpTo >= totalCost;
              const pct = totalCost > 0 ? Math.min(1, paidUpTo / totalCost) : 0;
              return (
                <View key={plan.id} className="gap-1.5">
                  <View className="flex-row items-center justify-between">
                    <Text className="font-medium text-gray-900">{plan.name}</Text>
                    <Text className="text-sm text-gray-500">
                      {formatCAD(paidUpTo)} / {formatCAD(totalCost)}
                    </Text>
                  </View>
                  <ProgressBar pct={pct} color={paidOff ? '#10B981' : '#f5b301'} />
                  <Text className="text-xs text-gray-400">
                    {paidOff ? 'Paid off 🎉' : `Remaining ${formatCAD(totalCost - paidUpTo)}`}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      <Card title="Recent Expenses">
        {recent.length === 0 ? (
          <EmptyText>No expenses this month.</EmptyText>
        ) : (
          <View className="gap-2">
            {recent.map((e) => (
              <View key={e.id} className="flex-row items-center gap-2">
                <View
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: categoryColor(store.categories, e.category) }}
                />
                <Text className="w-10 text-xs text-gray-400">{e.date.slice(5)}</Text>
                <Text className="flex-1 text-sm text-gray-700" numberOfLines={1}>
                  {e.description}
                </Text>
                <Text className="text-sm font-medium text-gray-900">{formatCAD(e.amount)}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}

function SavingsControl() {
  const store = useStore();
  const pct = store.savingsPercentForMonth;
  const set = (v: number) => store.setMonthSavingsOverride(Math.max(0, Math.min(90, v)));
  return (
    <Card title="Savings Goal (This Month)">
      <View className="flex-row items-center gap-3">
        <Pressable
          onPress={() => set(pct - 5)}
          className="h-10 w-10 items-center justify-center rounded-lg bg-gray-100 active:opacity-70"
        >
          <Ionicons name="remove" size={20} color="#374151" />
        </Pressable>
        <Text className="flex-1 text-center text-2xl font-semibold text-emerald-600">{pct}%</Text>
        <Pressable
          onPress={() => set(pct + 5)}
          className="h-10 w-10 items-center justify-center rounded-lg bg-gray-100 active:opacity-70"
        >
          <Ionicons name="add" size={20} color="#374151" />
        </Pressable>
      </View>
      <View className="mt-2 flex-row items-center justify-between">
        <Text className="text-xs text-gray-400">
          {store.hasMonthOverride
            ? 'Overriding your default this month'
            : `Using your ${store.defaultSavingsPercent}% default`}
        </Text>
        {store.hasMonthOverride ? (
          <Pressable onPress={() => store.setMonthSavingsOverride(null)}>
            <Text className="text-xs font-medium text-blue-600">Reset</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}
