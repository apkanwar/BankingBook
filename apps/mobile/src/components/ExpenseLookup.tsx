import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, formatCAD } from '@bankingbook/ui';
import {
  MAX_LOOKUP_PRESETS,
  summarizeDescriptions,
  lookupByMonth,
  presetMatching,
  type DescriptionSummary,
  type LookupPreset,
  type LookupRow,
} from '@bankingbook/core';

import { Button, Field, Input, Sheet, confirmDelete } from '@/components/ui';
import { useStore } from '@/lib/store';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

/**
 * Search the year's expense descriptions, tick one or more, and see how many
 * times and how much was spent on them, for the full year or per month.
 * Up to MAX_LOOKUP_PRESETS ticked sets can be saved as named presets (pills
 * above the search) and reloaded in one tap.
 */
export function ExpenseLookup({ rows }: { rows: LookupRow[] }) {
  const store = useStore();
  const presets = store.lookupPresets;
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<'year' | 'month'>('year');
  // The preset last loaded — prefills the save sheet's name.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const all = useMemo(() => summarizeDescriptions(rows), [rows]);
  const byKey = useMemo(() => new Map(all.map((d) => [d.key, d])), [all]);
  const q = query.trim().toLowerCase();
  // Results only appear while searching; picks stay as chips below.
  const matches = q ? all.filter((d) => d.key.includes(q)) : [];
  const months = useMemo(() => lookupByMonth(rows, selected), [rows, selected]);
  // A preset can name expenses with no rows this year; keep them listed (at
  // zero) rather than silently dropping them, so re-saving doesn't lose them.
  const presetLabel = (key: string) =>
    presets.flatMap((p) => p.items).find((i) => i.key === key)?.label ?? key;
  const picked: DescriptionSummary[] = selected.map(
    (k) => byKey.get(k) ?? { key: k, label: presetLabel(k), count: 0, total: 0 },
  );
  const matched = presetMatching(presets, selected);
  const loaded = presets.find((p) => p.id === loadedId);
  const totalCount = picked.reduce((s, d) => s + d.count, 0);
  const totalSpent = picked.reduce((s, d) => s + d.total, 0);

  function toggle(key: string) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  /** Clear the ticks, the loaded preset, and the search box. */
  function clearAll() {
    setSelected([]);
    setLoadedId(null);
    setQuery('');
  }

  /** Tap a preset to load it; tap the highlighted one again to unselect it. */
  function load(p: LookupPreset) {
    if (matched?.id === p.id) {
      clearAll();
      return;
    }
    setSelected(p.items.map((i) => i.key));
    setLoadedId(p.id);
    setQuery('');
  }

  async function remove(p: LookupPreset) {
    if (await confirmDelete(`Delete the “${p.name}” preset? Your expenses aren't affected.`)) {
      store.deleteLookupPreset(p.id);
      if (loadedId === p.id) setLoadedId(null);
    }
  }

  if (all.length === 0) {
    return <Text className="py-4 text-center text-sm text-gray-400">No expenses this year.</Text>;
  }

  return (
    <View className="gap-3">
      {presets.length > 0 ? (
        <View className="flex-row flex-wrap gap-1.5">
          {presets.map((p) => {
            const active = matched?.id === p.id;
            return (
              <View
                key={p.id}
                className={`flex-row items-center rounded-full border ${
                  active ? 'border-brand bg-brand-50' : 'border-gray-200 bg-white'
                }`}
              >
                <Pressable
                  onPress={() => load(p)}
                  onLongPress={() => remove(p)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  className="py-1.5 pl-3 pr-1 active:opacity-70"
                >
                  <Text
                    className={`text-sm font-medium ${active ? 'text-brand-700' : 'text-gray-700'}`}
                  >
                    {p.name}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => remove(p)}
                  hitSlop={6}
                  accessibilityLabel={`Delete ${p.name} preset`}
                  className="mr-1.5 rounded-full p-0.5 active:opacity-60"
                >
                  <Ionicons name="close" size={14} color={colors.gray[400]} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      <View className="flex-row items-center gap-2 rounded-full border border-gray-200 bg-white px-4">
        <Ionicons name="search" size={16} color={colors.gray[400]} />
        <TextInput
          className="flex-1 py-2.5 text-base text-gray-900"
          placeholder="Search expenses, e.g. McDonald's"
          placeholderTextColor={colors.gray[400]}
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
                      color={on ? colors.brand.DEFAULT : colors.gray[300]}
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
                <Ionicons name="close" size={12} color={colors.brand[800]} />
              </Pressable>
            ))}
            <Pressable
              onPress={clearAll}
              hitSlop={8}
              className="ml-1"
            >
              <Text className="text-xs font-medium text-gray-400">Clear</Text>
            </Pressable>
            {!matched ? (
              <Pressable
                onPress={() => setSaving(true)}
                hitSlop={8}
                className="ml-auto flex-row items-center gap-1 active:opacity-60"
              >
                <Ionicons name="bookmark-outline" size={14} color={colors.brand.DEFAULT} />
                <Text className="text-xs font-medium text-brand">Save preset</Text>
              </Pressable>
            ) : null}
          </View>

          <View className="flex-row rounded-full bg-gray-100 p-0.5">
            {(['year', 'month'] as const).map((v) => (
              <Pressable
                key={v}
                onPress={() => setView(v)}
                className={`flex-1 items-center rounded-full py-1.5 ${view === v ? 'bg-white' : ''}`}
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

      {saving ? (
        <SavePresetSheet
          presets={presets}
          defaultName={loaded?.name ?? ''}
          onClose={() => setSaving(false)}
          onSave={(name, replaceId) => {
            const result = store.saveLookupPreset({
              replaceId,
              name,
              items: picked.map((d) => ({ key: d.key, label: d.label })),
            });
            if (!result.ok) return result.error;
            setLoadedId(result.preset.id);
            setSaving(false);
            return null;
          }}
        />
      ) : null}
    </View>
  );
}

/** Name the current ticks and save them as a new preset or over an old one. */
function SavePresetSheet({
  presets,
  defaultName,
  onClose,
  onSave,
}: {
  presets: LookupPreset[];
  defaultName: string;
  onClose: () => void;
  /** Returns an error message, or null when saved. */
  onSave: (name: string, replaceId?: string) => string | null;
}) {
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const full = presets.length >= MAX_LOOKUP_PRESETS;
  const save = (replaceId?: string) => setError(onSave(name, replaceId));

  return (
    <Sheet visible onClose={onClose} title="Save Preset">
      <Field label="Name">
        <Input
          value={name}
          onChangeText={(t) => {
            setName(t);
            setError(null);
          }}
          placeholder="e.g. Fast Food"
          autoFocus
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (!full) save();
          }}
        />
      </Field>
      {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}

      <Button title="Save as New" onPress={() => save()} disabled={full} />
      {full ? (
        <Text className="mt-1.5 text-xs text-gray-500">
          You have {MAX_LOOKUP_PRESETS} presets — replace one below.
        </Text>
      ) : null}

      {presets.length > 0 ? (
        <View className="mt-5">
          <Text className="mb-2 text-xs font-medium text-gray-500">Or replace</Text>
          <View className="flex-row flex-wrap gap-2">
            {presets.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => save(p.id)}
                className="rounded-full border border-brand-200 px-4 py-2 active:bg-brand-100"
              >
                <Text className="text-sm font-medium text-brand-600">{p.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
