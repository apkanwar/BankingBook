import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCAD } from '@budgetbee/ui';

import { AddButton, Card, EmptyText, Screen, confirmDelete } from '@/components/ui';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { NotificationsBell } from '@/components/NotificationsBell';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { ImportSheet } from '@/components/ImportSheet';
import { useStore, categoryColor, type ExpenseRow } from '@/lib/store';

export default function Expenses() {
  const store = useStore();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [edit, setEdit] = useState<ExpenseRow | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const rows = [...store.monthExpenseRows].sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((s, e) => s + e.amount, 0);
  const allSelected = rows.length > 0 && selected.size === rows.length;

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

  return (
    <Screen>
      <View className="flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-gray-900">Expenses</Text>
        <View className="flex-row items-center gap-2">
          <NotificationsBell />
          <Pressable
            onPress={() => setImporting(true)}
            hitSlop={8}
            className="h-9 w-9 items-center justify-center rounded-full border border-gray-200 active:opacity-70"
          >
            <Ionicons name="cloud-upload-outline" size={18} color="#374151" />
          </Pressable>
          <AddButton onPress={() => setAdding(true)} />
        </View>
      </View>
      <MonthSwitcher />

      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-gray-500">
          {formatCAD(total)} across {rows.length} this month
        </Text>
        {rows.length > 0 ? (
          selecting ? (
            <View className="flex-row items-center gap-3">
              <Pressable
                onPress={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
              >
                <Text className="text-sm font-medium text-blue-600">
                  {allSelected ? 'None' : 'All'}
                </Text>
              </Pressable>
              <Pressable onPress={deleteSelected} disabled={selected.size === 0}>
                <Text className={`text-sm font-medium ${selected.size ? 'text-red-600' : 'text-gray-300'}`}>
                  Delete ({selected.size})
                </Text>
              </Pressable>
              <Pressable onPress={exitSelect}>
                <Text className="text-sm font-medium text-gray-500">Cancel</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setSelecting(true)}>
              <Text className="text-sm font-medium text-blue-600">Select</Text>
            </Pressable>
          )
        ) : null}
      </View>

      <Card>
        {rows.length === 0 ? (
          <EmptyText>No expenses this month.</EmptyText>
        ) : (
          <View>
            {rows.map((e) => {
              const isSel = selected.has(e.id);
              return (
                <Pressable
                  key={e.id}
                  onPress={() => (selecting ? toggle(e.id) : setEdit(e))}
                  className={`flex-row items-center gap-2 border-b border-gray-100 py-2.5 active:opacity-60 ${
                    isSel ? 'bg-amber-50' : ''
                  }`}
                >
                  {selecting ? (
                    <Ionicons
                      name={isSel ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={isSel ? '#f5b301' : '#d1d5db'}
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
                      {e.type === 'recurring' ? ' · recurring' : ''}
                    </Text>
                  </View>
                  <Text className="text-sm font-medium text-gray-900">{formatCAD(e.amount)}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      {adding ? <ExpenseFormModal visible onClose={() => setAdding(false)} /> : null}
      {edit ? <ExpenseFormModal visible edit={edit} onClose={() => setEdit(null)} /> : null}
      <ImportSheet visible={importing} onClose={() => setImporting(false)} />
    </Screen>
  );
}
