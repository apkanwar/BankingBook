import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { planTotals } from '@budgetbee/core';
import { formatCAD } from '@budgetbee/ui';

import { AddButton, Card, EmptyText, ProgressBar, Screen } from '@/components/ui';
import { NotificationsBell } from '@/components/NotificationsBell';
import { PlanFormModal } from '@/components/PlanModals';
import { useStore, categoryColor } from '@/lib/store';

export default function Plans() {
  const store = useStore();
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <Screen>
      <View className="flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-gray-900">Payment Plans</Text>
        <View className="flex-row items-center gap-2">
          <NotificationsBell />
          <AddButton onPress={() => setAdding(true)} />
        </View>
      </View>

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
          const paidOff = t.totalCost > 0 && t.totalPaid >= t.totalCost;
          const pct = t.totalCost > 0 ? Math.min(1, t.totalPaid / t.totalCost) : 0;
          return (
            <Pressable
              key={plan.id}
              onPress={() => router.push(`/plans/${plan.id}`)}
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
                <ProgressBar pct={pct} color={paidOff ? '#10B981' : '#f5b301'} />
                <Text className="mt-1 text-xs text-gray-500">
                  {paidOff
                    ? 'Paid off 🎉'
                    : `${formatCAD(t.totalPaid)} paid · ${formatCAD(t.totalRemaining)} left`}
                </Text>
              </Card>
            </Pressable>
          );
        })
      )}

      {adding ? <PlanFormModal visible onClose={() => setAdding(false)} /> : null}
    </Screen>
  );
}
