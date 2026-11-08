import { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Badge, Screen } from '@/components/ui';
import { AppHeader } from '@/components/AppHeader';
import { useLayout } from '@/lib/layout';

type IconName = keyof typeof Ionicons.glyphMap;

function MenuCard({
  icon,
  label,
  badge,
  onPress,
}: {
  icon: IconName;
  label: string;
  /** Small pill after the label, e.g. "Beta". */
  badge?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="mb-3 flex-row items-center gap-3 rounded-full border border-gray-100 bg-white px-4 py-4 active:opacity-70"
      style={{
        shadowColor: colors.black,
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
      }}
    >
      <Ionicons name={icon} size={22} color={colors.gray[900]} />
      <Text className="text-base font-semibold text-gray-900">{label}</Text>
      {badge ? <Badge label={badge} /> : null}
      <View className="flex-1" />
      <Ionicons name="chevron-forward" size={18} color={colors.gray[300]} />
    </Pressable>
  );
}

export default function Budget() {
  const router = useRouter();
  const go = (href: Href) => () => router.push(href);

  // With the open-landscape sidebar listing every section, this menu would
  // only duplicate it, so open Expenses on top (pushed, so rotating back to
  // the tab bar still has the menu underneath).
  const { sidebar } = useLayout();
  useFocusEffect(
    useCallback(() => {
      if (sidebar) router.push('/budget/expenses');
    }, [sidebar, router]),
  );

  return (
    <Screen>
      <AppHeader title="Details" />

      <View className="mt-1">
        <MenuCard icon="receipt-outline" label="Expenses" onPress={go('/budget/expenses')} />
        <MenuCard icon="wallet-outline" label="Income" onPress={go('/budget/income')} />
        <MenuCard icon="flag-outline" label="Plans" onPress={go('/budget/plans')} />
        <MenuCard icon="trending-up-outline" label="Investments" onPress={go('/budget/investments')} />
        <MenuCard icon="calendar-outline" label="Year" onPress={go('/budget/year')} />
      </View>
    </Screen>
  );
}
