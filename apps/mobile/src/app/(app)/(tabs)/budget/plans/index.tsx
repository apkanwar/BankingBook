import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { planTotals } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { Card, DetailHeader, EmptyText, ProgressBar, Screen } from '@/components/ui';
import { useStore, categoryColor, type PaymentPlan } from '@/lib/store';

// Order plans by lifecycle: unpaid balances first, then no-cost tracking plans
// still ongoing, then paid-off accomplishments, then finished (no unpaid
// expenses and the trip's end date has passed).
function planRank(plan: PaymentPlan, today: string): number {
  const t = planTotals(
    plan.items.map((i) => i.amount),
    plan.payments.map((p) => p.amount),
  );
  const hasCosts = t.totalCost > 0;
  const paidOff = hasCosts && t.totalPaid >= t.totalCost;
  const ended = plan.endDate != null && plan.endDate < today;
  if (hasCosts && !paidOff) return 0; // unpaid
  if (!hasCosts && !ended) return 1; // no unpaid expenses, ongoing
  if (paidOff) return 2; // paid off
  return 3; // no unpaid expenses, end date passed
}

export default function Plans() {
  const store = useStore();
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const plans = [...store.plans].sort(
    (a, b) => planRank(a, today) - planRank(b, today),
  );

  return (
    <Screen>
      <DetailHeader title="Payment Plans" onBack={() => router.back()} />

      {plans.length === 0 ? (
        <Card>
          <EmptyText>No payment plans yet.</EmptyText>
        </Card>
      ) : (
        plans.map((plan) => {
          const t = planTotals(
            plan.items.map((i) => i.amount),
            plan.payments.map((p) => p.amount),
          );
          const hasCosts = t.totalCost > 0;
          const paidOff = hasCosts && t.totalPaid >= t.totalCost;
          const settled = !hasCosts || paidOff;
          const pct = hasCosts ? Math.min(1, t.totalPaid / t.totalCost) : 1;
          return (
            <Pressable
              key={plan.id}
              onPress={() => router.push(`/budget/plans/${plan.id}`)}
              className="active:opacity-70"
            >
              <Card>
                <View className="mb-2 flex-row items-center gap-2">
                  <View
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: categoryColor(store.categories, plan.category) }}
                  />
                  <Text className="flex-1 text-base font-semibold text-gray-900">{plan.name}</Text>
                  <Text className="text-sm font-medium text-gray-900">{formatCAD(t.totalCost)}</Text>
                  <Ionicons name="chevron-forward" size={18} color="#d1d5db" />
                </View>
                {hasCosts ? (
                  <ProgressBar pct={pct} color={settled ? '#10B981' : '#f5b301'} />
                ) : null}
                <Text className="mt-1 text-xs text-gray-500">
                  {!hasCosts
                    ? 'No Unpaid Expenses 🎉'
                    : paidOff
                      ? 'Paid off 🎉'
                      : `${formatCAD(t.totalPaid)} paid · ${formatCAD(t.totalRemaining)} left`}
                </Text>
              </Card>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}
