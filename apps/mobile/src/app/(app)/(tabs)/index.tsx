import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activePlanOrder, monthSummary, planAsOf } from '@bankingbook/core';
import { formatCAD, formatPercent } from '@bankingbook/ui';

import { Card, EmptyText, ProgressBar, Screen, StatCard } from '@/components/ui';
import { DonutChart, Legend } from '@/components/charts';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { AppHeader } from '@/components/AppHeader';
import { QuickActionsCard } from '@/components/QuickActionsCard';
import { todayKey } from '@/lib/dates';
import { useStore, categoryColor } from '@/lib/store';

export default function Dashboard() {
  const store = useStore();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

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

  // Top 3 categories by share of their target used (over-budget ones first).
  const targetTeasers = store.smartTargets.targets
    .filter((t) => t.baseline !== null && t.finalTarget > 0)
    .map((t) => {
      const actual = store.monthExpenseRows
        .filter((r) => r.category === t.category)
        .reduce((s, r) => s + r.amount, 0);
      return { t, actual, used: actual / t.finalTarget };
    })
    .sort((a, b) => b.used - a.used)
    .slice(0, 3);

  // Plans still worth showing in the viewed month, most relevant first. Shared
  // with the quick actions card, which pays off whichever plan comes first.
  const visiblePlans = activePlanOrder(store.plans, store.monthKey);

  // "Recent" means already happened: scheduled plan payoffs and bills dated
  // later in the month are commitments, not spending that has occurred.
  const today = todayKey();
  const recent = store.monthExpenseRows.filter((r) => r.date <= today).slice(0, 8);

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor="#374151"
          colors={['#374151']}
          onRefresh={async () => {
            setRefreshing(true);
            await store.refresh();
            setRefreshing(false);
          }}
        />
      }
    >
      <AppHeader title="Home" />
      <MonthSwitcher />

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
        {/* Savings go negative when a month spends past its income — real
            dissaving, and it shouldn't be printed in green. */}
        <StatCard
          label="Saved"
          value={formatCAD(summary.actualSavings)}
          tone={summary.actualSavings >= 0 ? 'good' : 'bad'}
          sub={`target ${percent}%`}
        />
        <StatCard
          label="Savings Rate"
          value={formatPercent(summary.savingsRate)}
          tone={summary.savingsRate >= 0 ? 'good' : 'bad'}
        />
      </View>

      <QuickActionsCard spendableLeft={summary.spendableLeft} />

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

      {/* Smart Budget Targets teaser: the 3 categories closest to (or over)
          their limit this month. The full view is /budget/targets. */}
      {targetTeasers.length > 0 ? (
        <Pressable
          onPress={() => router.push('/budget/targets')}
          className="active:opacity-70"
        >
          <Card title="Budget Targets">
            <View className="gap-3">
              {targetTeasers.map(({ t, actual }) => {
                const over = actual > t.finalTarget;
                return (
                  <View key={t.category} className="gap-1.5">
                    <View className="flex-row items-center gap-2">
                      <View
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: categoryColor(store.categories, t.category),
                        }}
                      />
                      <Text className="flex-1 font-medium text-gray-900">
                        {t.category}
                      </Text>
                      <Text className="text-sm text-gray-500">
                        {formatCAD(actual)} / {formatCAD(t.finalTarget)}
                      </Text>
                    </View>
                    <ProgressBar
                      pct={
                        Math.max(t.finalTarget, actual) > 0
                          ? actual / Math.max(t.finalTarget, actual)
                          : 0
                      }
                      color={over ? '#ef4444' : '#10B981'}
                    />
                  </View>
                );
              })}
            </View>
          </Card>
        </Pressable>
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
                  <Text className="text-right text-xs text-gray-400">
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
          <EmptyText>No expenses yet this month.</EmptyText>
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
