import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCAD } from '@bankingbook/ui';
import { summarizeDescriptions, lookupByMonth, type LookupRow } from '@bankingbook/core';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

/**
 * Search the year's expense descriptions, tick one or more, and see how many
 * times and how much was spent on them, for the full year or per month.
 */
export function ExpenseLookup({ rows }: { rows: LookupRow[] }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<'year' | 'month'>('year');

  const all = useMemo(() => summarizeDescriptions(rows), [rows]);
  const byKey = useMemo(() => new Map(all.map((d) => [d.key, d])), [all]);
  const q = query.trim().toLowerCase();
  // Results only appear while searching; picks stay as chips below.
  const matches = q ? all.filter((d) => d.key.includes(q)) : [];
  const months = useMemo(() => lookupByMonth(rows, selected), [rows, selected]);
  const picked = selected.map((k) => byKey.get(k)).filter((d) => d !== undefined);
  const totalCount = picked.reduce((s, d) => s + d.count, 0);
  const totalSpent = picked.reduce((s, d) => s + d.total, 0);

  function toggle(key: string) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  if (all.length === 0) {
    return <Text className="py-4 text-center text-sm text-gray-400">No expenses this year.</Text>;
  }

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2 rounded-lg border border-gray-200 bg-white px-3">
        <Ionicons name="search" size={16} color="#9ca3af" />
        <TextInput
          className="flex-1 py-2.5 text-base text-gray-900"
          placeholder="Search expenses, e.g. McDonald's"
          placeholderTextColor="#9ca3af"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
      </View>

      {q ? (
        <View className="max-h-56 overflow-hidden rounded-lg border border-gray-200">
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {matches.length === 0 ? (
              <Text className="px-3 py-4 text-center text-sm text-gray-400">No matching expenses.</Text>
            ) : (
              matches.map((d, i) => {
                const on = selected.includes(d.key);
                return (
                  <Pressable
                    key={d.key}
                    onPress={() => toggle(d.key)}
                    className={`flex-row items-center gap-2 px-3 py-2 active:bg-gray-50 ${
                      i < matches.length - 1 ? 'border-b border-gray-100' : ''
                    }`}
                  >
                    <Ionicons
                      name={on ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={on ? '#0064DE' : '#d1d5db'}
                    />
                    <Text className="flex-1 text-sm text-gray-700" numberOfLines={1}>
                      {d.label}
                    </Text>
                    <Text className="text-xs text-gray-400">{d.count}×</Text>
                    <Text className="w-20 text-right text-xs text-gray-500">{formatCAD(d.total)}</Text>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}

      {picked.length === 0 ? (
        <Text className="py-2 text-center text-sm text-gray-400">
          Search for an expense and tick it to see how often you bought it.
        </Text>
      ) : (
        <>
          <View className="flex-row flex-wrap items-center gap-1.5">
            {picked.map((d) => (
              <Pressable
                key={d.key}
                onPress={() => toggle(d.key)}
                className="flex-row items-center gap-1 rounded-full bg-brand-50 py-1 pl-2.5 pr-1.5"
              >
                <Text className="text-xs font-medium text-brand-800">{d.label}</Text>
                <Ionicons name="close" size={12} color="#92400e" />
              </Pressable>
            ))}
            <Pressable onPress={() => setSelected([])} hitSlop={8} className="ml-1">
              <Text className="text-xs font-medium text-gray-400">Clear</Text>
            </Pressable>
          </View>

          <View className="flex-row rounded-lg bg-gray-100 p-0.5">
            {(['year', 'month'] as const).map((v) => (
              <Pressable
                key={v}
                onPress={() => setView(v)}
                className={`flex-1 items-center rounded-md py-1.5 ${view === v ? 'bg-white' : ''}`}
              >
                <Text
                  className={`text-xs font-medium ${view === v ? 'text-gray-900' : 'text-gray-500'}`}
                >
                  {v === 'year' ? 'Full year' : 'By month'}
                </Text>
              </Pressable>
            ))}
          </View>

          {view === 'year' ? (
            <View>
              {picked.map((d) => (
                <View key={d.key} className="flex-row items-center border-b border-gray-100 py-2">
                  <Text className="flex-1 text-sm text-gray-700" numberOfLines={1}>
                    {d.label}
                  </Text>
                  <Text className="w-20 text-right text-sm text-gray-500">{times(d.count)}</Text>
                  <Text className="w-24 text-right text-sm font-medium text-gray-900">
                    {formatCAD(d.total)}
                  </Text>
                </View>
              ))}
              {picked.length > 1 ? (
                <View className="flex-row items-center py-2">
                  <Text className="flex-1 text-sm font-semibold text-gray-900">Total</Text>
                  <Text className="w-20 text-right text-sm text-gray-500">{times(totalCount)}</Text>
                  <Text className="w-24 text-right text-sm font-semibold text-gray-900">
                    {formatCAD(totalSpent)}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View className="-mx-1 flex-row flex-wrap">
              {months.map((m) => (
                <View key={m.month} className="w-1/2 p-1">
                  <View className="rounded-lg border border-gray-100 p-2.5">
                    <View className="flex-row items-baseline justify-between">
                      <Text className="text-sm font-medium text-gray-800">{MONTHS[m.month - 1]}</Text>
                      <Text className="text-sm font-semibold text-gray-900">{formatCAD(m.total)}</Text>
                    </View>
                    <Text className="text-xs text-gray-500">{times(m.count)}</Text>
                    {picked.length > 1
                      ? picked
                          .filter((d) => m.byKey[d.key])
                          .map((d) => (
                            <Text key={d.key} className="text-xs text-gray-400" numberOfLines={1}>
                              {d.label}: {m.byKey[d.key]!.count}× · {formatCAD(m.byKey[d.key]!.total)}
                            </Text>
                          ))
                      : null}
                  </View>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}
