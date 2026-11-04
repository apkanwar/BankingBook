import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { useStore } from '@/lib/store';

/**
 * Category input as a search box: filters existing categories as you type, tap a
 * suggestion to pick it, or create a new one inline when there's no exact match.
 * Keeps the `{ value, onChange }` API used by the expense/plan forms + importer.
 */
export function CategoryPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const store = useStore();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  // When blurred, show the selected `value`; while editing, show the live query.
  const display = focused ? query : value;
  const q = query.trim().toLowerCase();
  const matches = store.categories.filter((c) => c.name.toLowerCase().includes(q));
  const exact = store.categories.some((c) => c.name.toLowerCase() === q);

  const pick = (name: string) => {
    onChange(name);
    setQuery(name);
    setFocused(false);
    Keyboard.dismiss();
  };

  const create = () => {
    const name = query.trim();
    if (!name || exact) return;
    store.addCategory(name);
    pick(name);
  };

  const selectedColor = store.categories.find((c) => c.name === value)?.color;

  return (
    <View>
      <View className="flex-row items-center gap-2 rounded-full border border-gray-200 px-4">
        {selectedColor ? (
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: selectedColor }} />
        ) : (
          <Ionicons name="search" size={16} color={colors.gray[400]} />
        )}
        <TextInput
          value={display}
          onChangeText={setQuery}
          onFocus={() => {
            setQuery(value);
            setFocused(true);
          }}
          placeholder="Search or create a category…"
          placeholderTextColor={colors.gray[400]}
          textAlignVertical="center"
          className="flex-1 py-2.5 text-base text-gray-900"
          style={{ includeFontPadding: false, lineHeight: 16 }}
        />
        {query.length > 0 ? (
          <Pressable onPress={() => { setQuery(''); setFocused(true); }} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.gray[300]} />
          </Pressable>
        ) : null}
      </View>

      {focused ? (
        <View className="mt-1 overflow-hidden rounded-lg border border-gray-200">
          <ScrollView style={{ maxHeight: 180 }} keyboardShouldPersistTaps="handled">
            {matches.map((c) => (
              <Pressable
                key={c.name}
                onPress={() => pick(c.name)}
                className={`flex-row items-center gap-2 border-b border-gray-100 px-3 py-2.5 active:bg-gray-50 ${
                  c.name === value ? 'bg-brand-50' : ''
                }`}
              >
                <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                <Text className="flex-1 text-sm text-gray-800">{c.name}</Text>
                {c.name === value ? (
                  <Ionicons name="checkmark" size={16} color={colors.brand.DEFAULT} />
                ) : null}
              </Pressable>
            ))}
            {query.trim() && !exact ? (
              <Pressable
                onPress={create}
                className="flex-row items-center gap-2 px-3 py-2.5 active:bg-gray-50"
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.brand.DEFAULT} />
                <Text className="flex-1 text-sm font-medium text-gray-900">
                  Create “{query.trim()}”
                </Text>
              </Pressable>
            ) : null}
            {matches.length === 0 && !query.trim() ? (
              <Text className="px-3 py-2.5 text-sm text-gray-400">No categories yet.</Text>
            ) : null}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
