import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, formatCAD } from '@bankingbook/ui';

import { Card, DetailHeader, EmptyText, Screen, confirmDelete } from '@/components/ui';
import { GlassIconButton, GlassSurface, DARK_TINT } from '@/components/glass';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { useStore, categoryColor, type ExpenseRow } from '@/lib/store';
import { useLayout } from '@/lib/layout';
import { barButton } from '@/lib/native-header';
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
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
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
  const allSelected = filtered.length > 0 && filtered.every((r) => selected.has(r.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function exitSelect() {
    setSelecting(false);
    setSelected(new Set());
  }
  async function deleteSelected() {
    if (selected.size === 0) return;
    if (await confirmDelete(`Delete ${selected.size} expense${selected.size === 1 ? '' : 's'}?`)) {
      rows.filter((r) => selected.has(r.id)).forEach((r) => store.deleteExpense(r));
      exitSelect();
    }
  }

  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)));

  // Folded and in open landscape, the select controls are native buttons in
  // iOS 27.1's vertical bar (see budget/_layout).
  const { nativeBack: nativeSelect } = useLayout();
  // A shared book is view-only: no select mode, rows don't open the editor.
  const { readOnly } = store;
  const selectItems =
    rows.length === 0 || readOnly
      ? []
      : !selecting
        ? [barButton('Select', 'checkmark.circle', () => setSelecting(true))]
        : [
            barButton('Done', 'xmark', exitSelect),
            barButton(
              allSelected ? 'Deselect All' : 'Select All',
              allSelected ? 'checkmark.circle.fill' : 'checklist',
              toggleAll,
            ),
            barButton('Delete', 'trash', deleteSelected, { disabled: selected.size === 0 }),
          ];

  const selectControls =
    rows.length === 0 || readOnly ? null : !selecting ? (
      <GlassIconButton icon="checkmark-circle-outline" onPress={() => setSelecting(true)} />
    ) : (
      // X + select-all + trash, connected in one glass pill.
      <GlassSurface
        colorScheme="dark"
        tintColor={DARK_TINT}
        style={{ height: 40, borderRadius: 999, justifyContent: 'center' }}
      >
        <View className="h-10 flex-row items-center px-2 gap-2">
          <Pressable
            onPress={exitSelect}
            hitSlop={4}
            className="h-10 w-9 items-center justify-center active:opacity-60"
          >
            <Ionicons name="close" size={20} color={colors.white} />
          </Pressable>
          <Pressable
            onPress={toggleAll}
            hitSlop={4}
            className="h-10 w-9 items-center justify-center active:opacity-60"
          >
            <Ionicons
              name={allSelected ? 'checkmark-done' : 'checkmark-done-outline'}
              size={20}
              color={colors.white}
            />
          </Pressable>
          <Pressable
            onPress={deleteSelected}
            disabled={selected.size === 0}
            hitSlop={4}
            className="h-10 w-9 items-center justify-center active:opacity-60"
          >
            <Ionicons
              name="trash-outline"
              size={19}
              color={selected.size ? colors.white : 'rgba(255,255,255,0.45)'}
            />
          </Pressable>
        </View>
      </GlassSurface>
    );

  return (
    <Screen>
      {nativeSelect ? (
        <Stack.Screen options={{ unstable_headerRightItems: () => selectItems }} />
      ) : null}
      {root ? (
        // A shared book's tab: Home's header (profile, bell, banner).
        <AppHeader title="Expenses" />
      ) : (
        <DetailHeader
          title="Expenses"
          onBack={() => router.back()}
          right={nativeSelect ? null : selectControls}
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
        filtered.map((e) => {
          const isSel = selected.has(e.id);
          return (
            <Pressable
              key={e.id}
              onPress={() => (selecting ? toggle(e.id) : setEdit(e))}
              disabled={readOnly}
              className="active:opacity-70"
            >
              <Card>
                <View className="flex-row items-center gap-2">
                  {selecting ? (
                    <Ionicons
                      name={isSel ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={isSel ? colors.brand.DEFAULT : colors.gray[300]}
                    />
                  ) : (
                    <View
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: categoryColor(store.categories, e.category) }}
                    />
                  )}
                  <Text className="w-10 text-xs text-gray-400">{e.date.slice(5)}</Text>
                  <View className="flex-1">
                    <Text className="text-sm text-gray-800" numberOfLines={1}>
                      {e.description}
                    </Text>
                    <Text className="text-xs text-gray-400">
                      {e.category}
                      {e.type === 'recurring' ? ' · Recurring' : ''}
                    </Text>
                  </View>
                  <Text className="text-sm font-medium text-gray-900">{formatCAD(e.amount)}</Text>
                </View>
              </Card>
            </Pressable>
          );
        })
      )}

      {edit ? <ExpenseFormModal visible edit={edit} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}
