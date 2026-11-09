import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Button, Card, Input, confirmDelete } from './ui';
import { CategoryPicker } from './CategoryPicker';
import { useStore } from '@/lib/store';

export function MerchantRulesCard() {
  const store = useStore();
  const [match, setMatch] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Food');
  const [open, setOpen] = useState(false);

  function add() {
    if (!match.trim()) return;
    store.addCategory(category);
    store.addMerchantRule({ match: match.trim(), name: name.trim(), category });
    setMatch('');
    setName('');
  }

  return (
    <Card title="Merchant Rules">
      <Text className="mb-3 text-xs text-gray-500">
        When an imported transaction&apos;s description contains your text, use this
        category (and an optional name). Rules override the automatic guess.
      </Text>

      {store.merchantRules.length > 0 ? (
        <View className="mb-3 rounded-xl border border-gray-200 bg-gray-50 p-2">
          <Pressable
            onPress={() => setOpen((o) => !o)}
            className="flex-row items-center justify-between"
          >
            <Text className="text-sm font-medium text-gray-600">
              Your rules ({store.merchantRules.length})
            </Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.gray[400]} />
          </Pressable>
          {open
            ? store.merchantRules.map((r) => (
                <View
                  key={r.id}
                  className="mt-1 flex-row items-center gap-2 border-t border-gray-200 pt-2"
                >
                  <View className="flex-1">
                    <Text className="text-sm text-gray-800" numberOfLines={1}>
                      “{r.match}” → {r.name || '(auto name)'}
                    </Text>
                    <Text className="text-xs text-gray-400">{r.category}</Text>
                  </View>
                  <Pressable
                    onPress={async () => {
                      if (await confirmDelete('Delete this rule?')) store.deleteMerchantRule(r.id);
                    }}
                    hitSlop={8}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.negative} />
                  </Pressable>
                </View>
              ))
            : null}
        </View>
      ) : null}

      <View className="gap-2">
        <Input value={match} onChangeText={setMatch} placeholder="If description contains (e.g. Tim's)" autoCapitalize="none" />
        <Input value={name} onChangeText={setName} placeholder="Rename to (optional), e.g. Tim Hortons" />
        <CategoryPicker value={category} onChange={setCategory} />
        <Button title="Add Rule" onPress={add} disabled={!match.trim()} />
      </View>
    </Card>
  );
}
