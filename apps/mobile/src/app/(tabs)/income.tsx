import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatCAD } from '@budgetbee/ui';

import { AddButton, Card, EmptyText, Screen } from '@/components/ui';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { NotificationsBell } from '@/components/NotificationsBell';
import { IncomeFormModal } from '@/components/IncomeFormModal';
import { useStore, type Income as IncomeRow } from '@/lib/store';

export default function Income() {
  const store = useStore();
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<IncomeRow | null>(null);

  const rows = [...store.monthIncomes].sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((s, i) => s + i.amount, 0);

  return (
    <Screen>
      <View className="flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-gray-900">Income</Text>
        <View className="flex-row items-center gap-2">
          <NotificationsBell />
          <AddButton onPress={() => setAdding(true)} />
        </View>
      </View>
      <MonthSwitcher />
      <Text className="text-sm text-gray-500">{formatCAD(total)} this month</Text>

      <Card>
        {rows.length === 0 ? (
          <EmptyText>No income for this month.</EmptyText>
        ) : (
          <View>
            {rows.map((i) => (
              <Pressable
                key={i.id}
                onPress={() => setEdit(i)}
                className="flex-row items-center gap-2 border-b border-gray-100 py-2.5 active:opacity-60"
              >
                <Text className="w-10 text-xs text-gray-400">{i.date.slice(5)}</Text>
                <Text className="flex-1 text-sm text-gray-800">{i.source}</Text>
                <Text className="text-sm font-medium text-gray-900">{formatCAD(i.amount)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      {adding ? <IncomeFormModal visible onClose={() => setAdding(false)} /> : null}
      {edit ? <IncomeFormModal visible edit={edit} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}
