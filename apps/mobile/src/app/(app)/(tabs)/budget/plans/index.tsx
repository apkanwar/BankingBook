import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { planTotals } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { Card, DetailHeader, EmptyText, ProgressBar, Screen } from '@/components/ui';
import { useStore, categoryColor } from '@/lib/store';

export default function Plans() {
  const store = useStore();
  const router = useRouter();

  return (
    <Screen>
      <DetailHeader title="Payment Plans" onBack={() => router.back()} />

      {store.plans.length === 0 ? (
        <Card>
          <EmptyText>No payment plans yet.</EmptyText>
        </Card>
      ) : (
        store.plans.map((plan) => {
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
