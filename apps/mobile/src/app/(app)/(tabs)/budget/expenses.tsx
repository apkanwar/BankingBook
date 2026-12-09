import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, formatCAD } from '@bankingbook/ui';

import { Card, DetailHeader, EmptyText, Screen, confirmDelete } from '@/components/ui';
import { NativeSwipeList, type SwipeListRow } from '@/components/NativeSwipeList';
import { useListSelect } from '@/components/ListSelect';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { useStore, categoryColor, type ExpenseRow } from '@/lib/store';
import { useLayout } from '@/lib/layout';
import { useSectionStack } from '@/lib/section-stack';
import { SharedSection } from '@/components/NotSharedScreen';
import { AppHeader } from '@/components/AppHeader';

// The sort chip cycles through these in order.
type Sort = 'newest' | 'oldest' | 'highest' | 'lowest';
const SORTS: Sort[] = ['newest', 'oldest', 'highest', 'lowest'];
const SORT_LABEL: Record<Sort, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  highest: 'Highest',
  lowest: 'Lowest',
};

/** Hidden when the open shared book doesn't include it. */
export default function Expenses() {
  return (
    <SharedSection tab="expenses" title="Expenses">
      <ExpensesScreen />
    </SharedSection>
  );
}

/** `root`: a shared book's own Expenses tab, with Home's header. */
export function ExpensesScreen({ root = false }: { root?: boolean }) {
  useSectionStack();
  const store = useStore();
  const router = useRouter();
  const [edit, setEdit] = useState<ExpenseRow | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('newest');

  const rows = [...store.monthExpenseRows].sort((a, b) => {
    if (sort === 'oldest') return a.date.localeCompare(b.date);
    // Equal amounts fall back to newest first.
    const byAmount =
      sort === 'highest' ? b.amount - a.amount : sort === 'lowest' ? a.amount - b.amount : 0;
    return byAmount || b.date.localeCompare(a.date);
  });
  const total = rows.reduce((s, e) => s + e.amount, 0);
  const q = search.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) => r.description.toLowerCase().includes(q) || r.category.toLowerCase().includes(q),
      )
    : rows;
  // A shared book is view-only: no select mode, no swipes, rows don't open
  // the editor.
  const { readOnly } = store;
  const select = useListSelect({
    ids: filtered.map((r) => r.id),
    disabled: rows.length === 0 || readOnly,
    onDelete: async (ids) => {
      if (!(await confirmDelete(`Delete ${ids.length} expense${ids.length === 1 ? '' : 's'}?`))) {
        return false;
      }
      rows.filter((r) => ids.includes(r.id)).forEach((r) => store.deleteExpense(r));
      return true;
    },
  });
  // Folded and in open landscape, the select controls are native buttons in
  // iOS 27.1's vertical bar (see budget/_layout).
  const { nativeBack: nativeSelect } = useLayout();

  const listRows: SwipeListRow[] = filtered.map((e) => ({
    id: e.id,
    title: e.description,
    lines: [`${e.date.slice(5)} · ${e.category}${e.type === 'recurring' ? ' · Recurring' : ''}`],
    dot: categoryColor(store.categories, e.category),
    badge: { label: formatCAD(e.amount), color: colors.gray[900] },
    onPress: readOnly ? undefined : () => setEdit(e),
    trailing: readOnly
      ? undefined
      : {
          label: 'Delete',
          sf: 'trash',
          md: 'delete',
          color: colors.negative,
          destructive: true,
          onPress: async () => {
            const what = e.type === 'recurring' ? 'recurring expense' : 'expense';
            if (await confirmDelete(`Delete this ${what}?`)) store.deleteExpense(e);
          },
        },
  }));

  return (
    <Screen>
      {nativeSelect ? (
        <Stack.Screen options={{ unstable_headerRightItems: () => select.barItems }} />
      ) : null}
      {root ? (
        // A shared book's tab: Home's header (profile, bell, banner).
        <AppHeader title="Expenses" />
      ) : (
        <DetailHeader
          title="Expenses"
          onBack={() => router.back()}
          right={nativeSelect ? null : select.controls}
          hideBackWithSidebar
        />
      )}
      <MonthSwitcher />

      <Text className="text-lg text-black text-center">
        {formatCAD(total)}
      </Text>
      <Text className="text-sm text-gray-500 text-center">
        with {rows.length} purchases this month
      </Text>

      {rows.length > 0 ? (
        <View className="flex-row items-center gap-2">
          <View className="flex-1 flex-row items-center gap-2 rounded-full border border-gray-200 bg-white px-4">
            <Ionicons name="search" size={16} color={colors.gray[400]} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search expenses"
              placeholderTextColor={colors.gray[400]}
              className="flex-1 py-2.5 text-base text-gray-900"
              style={{ lineHeight: 16 }}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.gray[300]} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => setSort((s) => SORTS[(SORTS.indexOf(s) + 1) % SORTS.length]!)}
            accessibilityLabel={`Sort: ${SORT_LABEL[sort]}. Tap to change.`}
            hitSlop={6}
            className="h-10 flex-row items-center gap-1 rounded-full border border-gray-200 bg-white px-3 active:opacity-70"
          >
            <Ionicons name="swap-vertical" size={16} color={colors.gray[500]} />
            <Text className="text-xs text-gray-600">
              {SORT_LABEL[sort]}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {rows.length === 0 ? (
        <Card>
          <EmptyText>No expenses this month.</EmptyText>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyText>No expenses match “{search}”.</EmptyText>
        </Card>
      ) : (
        <NativeSwipeList rows={listRows} selection={select.selection} />
      )}

      {edit ? <ExpenseFormModal visible edit={edit} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}
