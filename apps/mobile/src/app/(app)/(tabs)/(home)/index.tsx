import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { activePlanOrder, monthSummary, planAsOf, savingsRateInfo } from '@bankingbook/core';
import { colors, formatCAD, formatPercentAccounting } from '@bankingbook/ui';

import { Card, EmptyText, Grid, ProgressBar, Screen, StatCard } from '@/components/ui';
import { DonutChart, Legend } from '@/components/charts';
import { InfoTip } from '@/components/InfoTip';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { AppHeader } from '@/components/AppHeader';
import { QuickActionsCard } from '@/components/QuickActionsCard';
import { SharedTabScreen } from '@/components/SharedTabScreen';
import { todayKey } from '@/lib/dates';
import { useSharing } from '@/lib/sharing';
import { useStore, categoryColor } from '@/lib/store';

/** Home: the dashboard, or in a shared book its first shared part. */
export default function Home() {
  const { readOnly } = useSharing();
  if (readOnly) return <SharedTabScreen slot={0} />;
  return <Dashboard />;
}

function Dashboard() {
  const store = useStore();
  const [refreshing, setRefreshing] = useState(false);
  // A shared book may leave tabs out; their figures read "Hidden" here.
  const { canSee } = useSharing();
  const showIncome = canSee('income');
  const showExpenses = canSee('expenses');
  const showPlans = canSee('plans');
  // Spendable, saved and the rate all need both income and spending.
  const showBudget = showIncome && showExpenses;
  const HIDDEN = 'Hidden';

  if (store.loading) {
    return (
      <Screen>
        <ActivityIndicator className="py-10" color={colors.gray[400]} accessibilityLabel="Loading" />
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
    investments: store.investmentsFor(store.monthKey),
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
          tintColor={colors.gray[700]}
          colors={[colors.gray[700]]}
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

      <Grid columns={{ compact: 2, wide: 4 }}>
        {/* An overage is covered — by this month's savings first, then by
            chequing (what earlier months saved) — so it never reads below $0. */}
        <StatCard
          label="Spendable Left"
          value={showBudget ? formatCAD(summary.spendableShown) : HIDDEN}
          tone={showBudget && summary.onTrack ? 'good' : 'default'}
          sub={
            !showBudget
              ? undefined
              : summary.onTrack
                ? `of ${formatCAD(summary.expenseBudget)}`
                : `${formatCAD(summary.overBudgetBy)} over, covered`
          }
        />
        <StatCard
          label="Income"
          value={showIncome ? formatCAD(income) : HIDDEN}
          tone={showIncome ? 'info' : 'default'}
        />
        {/* A month that spends past its income saved nothing — the rest came
            out of chequing, which the rate still shows as (x)%. */}
        <StatCard
          label="Saved"
          value={showBudget ? formatCAD(summary.savedShown) : HIDDEN}
          tone={!showBudget || summary.fromChequing > 0 ? 'default' : 'good'}
          sub={
            !showBudget
              ? undefined
              : summary.fromChequing > 0
                ? `${formatCAD(summary.fromChequing)} from chequing`
                : `target ${percent}%`
          }
        />
        <StatCard
          label="Savings Rate"
          value={showBudget ? formatPercentAccounting(summary.savingsRate) : HIDDEN}
          tone={!showBudget ? 'default' : summary.savingsRate >= 0 ? 'good' : 'bad'}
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
      </Grid>

      {store.readOnly ? null : <QuickActionsCard spendableLeft={summary.spendableLeft} />}

      {showIncome ? <SavingsControl /> : null}

      {showExpenses && (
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
      )}

      {showPlans && (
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
                    <ProgressBar pct={pct} color={paidOff ? colors.positive : colors.brand.DEFAULT} />
                    <Text className="text-right text-xs text-gray-400">
                      {paidOff ? 'Paid off 🎉' : `Remaining ${formatCAD(totalCost - paidUpTo)}`}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </Card>
      )}

      {showExpenses && (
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
      )}
    </Screen>
  );
}

function SavingsControl() {
  const store = useStore();
  const pct = store.savingsPercentForMonth;
  const set = (v: number) => store.setMonthSavingsOverride(Math.max(0, Math.min(90, v)));
  // Read-only in a shared book: just the rate.
  const editable = !store.readOnly;
  return (
    <Card title="Savings Goal (This Month)">
      <View className="flex-row items-center gap-3">
        <Pressable
          onPress={() => set(pct - 5)}
          disabled={!editable}
          accessibilityLabel="Decrease savings goal"
          className={`h-10 w-10 items-center justify-center rounded-full bg-gray-100 active:opacity-70 ${editable ? '' : 'opacity-0'}`}
        >
          <Ionicons name="remove" size={20} color={colors.gray[700]} />
        </Pressable>
        <Text className="flex-1 text-center text-2xl font-semibold text-saved">{pct}%</Text>
        <Pressable
          onPress={() => set(pct + 5)}
          disabled={!editable}
          accessibilityLabel="Increase savings goal"
          className={`h-10 w-10 items-center justify-center rounded-full bg-gray-100 active:opacity-70 ${editable ? '' : 'opacity-0'}`}
        >
          <Ionicons name="add" size={20} color={colors.gray[700]} />
        </Pressable>
      </View>
      <View className="mt-2 flex-row items-center justify-between">
        <Text className="text-xs text-gray-400">
          {store.hasMonthOverride
            ? `Overriding your ${store.year} goal this month`
            : `Using your ${store.year} goal of ${store.savingsGoal}%`}
        </Text>
        {store.hasMonthOverride && editable ? (
          <Pressable onPress={() => store.setMonthSavingsOverride(null)}>
            <Text className="text-xs font-medium text-blue-600">Reset</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}
