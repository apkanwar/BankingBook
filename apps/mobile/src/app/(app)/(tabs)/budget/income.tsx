import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatCAD } from '@bankingbook/ui';

import { Card, DetailHeader, EmptyText, Screen } from '@/components/ui';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { IncomeFormModal } from '@/components/IncomeFormModal';
import { useStore, type Income as IncomeRow } from '@/lib/store';
import { useSectionStack } from '@/lib/section-stack';
import { SharedSection } from '@/components/NotSharedScreen';

/** Hidden when the open shared book doesn't include it. */
export default function Income() {
  return (
    <SharedSection tab="income" title="Income">
      <IncomeScreen />
    </SharedSection>
  );
}

function IncomeScreen() {
  useSectionStack();
  const store = useStore();
  const router = useRouter();
  const [edit, setEdit] = useState<IncomeRow | null>(null);

  const rows = [...store.monthIncomes].sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((s, i) => s + i.amount, 0);

  return (
    <Screen>
      <DetailHeader title="Income" onBack={() => router.back()} hideBackWithSidebar />
      <MonthSwitcher />
      <Text className="text-sm text-gray-500">{formatCAD(total)} this month</Text>

      {rows.length === 0 ? (
        <Card>
          <EmptyText>No income for this month.</EmptyText>
        </Card>
      ) : (
        rows.map((i) => (
          <Pressable
            key={i.id}
            onPress={() => setEdit(i)}
            // A shared book is view-only.
            disabled={store.readOnly}
            className="active:opacity-70"
          >
            <Card>
              <View className="flex-row items-center gap-2">
                <Text className="w-10 text-xs text-gray-400">{i.date.slice(5)}</Text>
                <Text className="flex-1 text-sm text-gray-800">{i.source}</Text>
                <Text className="text-sm font-medium text-gray-900">{formatCAD(i.amount)}</Text>
              </View>
            </Card>
          </Pressable>
        ))
      )}

      {edit ? <IncomeFormModal visible edit={edit} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}
