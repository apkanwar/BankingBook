import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { useStore } from '@/lib/store';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function MonthSwitcher() {
  const store = useStore();

  function shift(delta: number) {
    let m = store.month + delta;
    let y = store.year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    store.setMonth(m);
    store.setYear(y);
  }

  return (
    <View className="flex-row items-center justify-between rounded-full border border-gray-200 bg-white px-2 py-1.5">
      <Pressable onPress={() => shift(-1)} hitSlop={10} className="p-1">
        <Ionicons name="chevron-back" size={20} color={colors.gray[500]} />
      </Pressable>
      <Text className="text-sm font-semibold text-gray-900">
        {MONTH_NAMES[store.month - 1]} {store.year}
      </Text>
      <Pressable onPress={() => shift(1)} hitSlop={10} className="p-1">
        <Ionicons name="chevron-forward" size={20} color={colors.gray[500]} />
      </Pressable>
    </View>
  );
}
