import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Input } from './ui';
import { useStore } from '@/lib/store';

/**
 * Description input with the user's previous descriptions underneath while
 * it's focused (the mobile twin of the web's description Combobox): typing
 * filters them, tapping one fills it in. Any new text is kept as typed.
 */
export function DescriptionPicker({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const store = useStore();
  const [focused, setFocused] = useState(false);

  const q = value.trim().toLowerCase();
  // Everything containing what's typed, minus an exact match (it's already
  // in the box).
  const matches = store.descriptions.filter((d) => {
    const l = d.toLowerCase();
    return l.includes(q) && l !== q;
  });

  const pick = (d: string) => {
    onChange(d);
    setFocused(false);
    Keyboard.dismiss();
  };

  return (
    <View>
      <Input
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCorrect={false}
      />
      {focused && matches.length > 0 ? (
        <View className="mt-1 overflow-hidden rounded-lg border border-gray-200">
          <ScrollView style={{ maxHeight: 180 }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {matches.map((d) => (
              <Pressable
                key={d}
                onPress={() => pick(d)}
                className="flex-row items-center gap-2 border-b border-gray-100 px-3 py-2.5 active:bg-gray-50"
              >
                <Ionicons name="time-outline" size={15} color={colors.gray[400]} />
                <Text className="flex-1 text-sm text-gray-800" numberOfLines={1}>
                  {d}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
