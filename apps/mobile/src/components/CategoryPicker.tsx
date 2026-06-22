import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useStore } from '@/lib/store';

export function CategoryPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const store = useStore();
  const [newCat, setNewCat] = useState('');
  const exists = store.categories.some(
    (c) => c.name.toLowerCase() === newCat.trim().toLowerCase(),
  );

  return (
    <View>
      <View className="flex-row flex-wrap gap-2">
        {store.categories.map((c) => {
          const selected = c.name === value;
          return (
            <Pressable
              key={c.name}
              onPress={() => onChange(c.name)}
              className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 ${
                selected ? 'border-brand bg-amber-50' : 'border-gray-200'
              }`}
            >
              <View
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: c.color }}
              />
              <Text
                className={`text-sm ${selected ? 'font-medium text-gray-900' : 'text-gray-600'}`}
              >
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View className="mt-2 flex-row gap-2">
        <TextInput
          value={newCat}
          onChangeText={setNewCat}
          placeholder="New category…"
          placeholderTextColor="#9ca3af"
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
        />
        <Pressable
          disabled={!newCat.trim() || exists}
          onPress={() => {
            const name = newCat.trim();
            store.addCategory(name);
            onChange(name);
            setNewCat('');
          }}
          className={`items-center justify-center rounded-lg bg-brand px-4 ${
            !newCat.trim() || exists ? 'opacity-40' : ''
          }`}
        >
          <Text className="text-sm font-semibold text-brand-dark">Add</Text>
        </Pressable>
      </View>
    </View>
  );
}
