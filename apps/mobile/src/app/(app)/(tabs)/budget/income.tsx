import { useState } from 'react';
import { Text } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { colors, formatCAD } from '@bankingbook/ui';

import { Card, DetailHeader, EmptyText, Screen, confirmDelete } from '@/components/ui';
import { NativeSwipeList, type SwipeListRow } from '@/components/NativeSwipeList';
import { useListSelect } from '@/components/ListSelect';
import { useLayout } from '@/lib/layout';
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
  // A shared book is view-only: no select mode, no swipes, no editor.
  const { readOnly } = store;
  const select = useListSelect({
    ids: rows.map((r) => r.id),
    disabled: rows.length === 0 || readOnly,
    onDelete: async (ids) => {
      const n = ids.length;
      if (!(await confirmDelete(`Delete ${n} income source${n === 1 ? '' : 's'}?`))) return false;
      ids.forEach((id) => store.deleteIncome(id));
      return true;
    },
  });
  // Folded and in open landscape, the select controls are native buttons in
  // the vertical bar (see budget/_layout).
  const { nativeBack: nativeSelect } = useLayout();

  const listRows: SwipeListRow[] = rows.map((i) => ({
    id: i.id,
    title: i.source,
    lines: [i.date.slice(5)],
    badge: { label: formatCAD(i.amount), color: colors.gray[900] },
    onPress: readOnly ? undefined : () => setEdit(i),
    trailing: readOnly
      ? undefined
      : {
          label: 'Delete',
          sf: 'trash',
          md: 'delete',
          color: colors.negative,
          destructive: true,
          onPress: async () => {
            if (await confirmDelete('Delete this income source?')) store.deleteIncome(i.id);
          },
        },
  }));

  return (
    <Screen>
      {nativeSelect ? (
        <Stack.Screen options={{ unstable_headerRightItems: () => select.barItems }} />
      ) : null}
      <DetailHeader
        title="Income"
        onBack={() => router.back()}
        right={nativeSelect ? null : select.controls}
        hideBackWithSidebar
      />
      <MonthSwitcher />
      <Text className="text-sm text-gray-500">{formatCAD(total)} this month</Text>

      {rows.length === 0 ? (
        <Card>
          <EmptyText>No income for this month.</EmptyText>
        </Card>
      ) : (
        <NativeSwipeList rows={listRows} selection={select.selection} />
      )}

      {edit ? <IncomeFormModal visible edit={edit} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}
