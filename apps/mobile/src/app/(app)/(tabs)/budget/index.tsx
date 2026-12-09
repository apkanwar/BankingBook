import { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { BookTab } from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Badge, Screen } from '@/components/ui';
import { AppHeader } from '@/components/AppHeader';
import { useLayout } from '@/lib/layout';
import { useSharing } from '@/lib/sharing';
import { InvestmentsScreen } from './investments';
import { PlansScreen } from './plans';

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

// Details sections, in menu order. A shared book may leave some out.
const SECTIONS: { tab: BookTab; icon: IconName; label: string; href: Href & string }[] = [
  { tab: 'expenses', icon: 'receipt-outline', label: 'Expenses', href: '/budget/expenses' },
  { tab: 'income', icon: 'wallet-outline', label: 'Income', href: '/budget/income' },
  { tab: 'plans', icon: 'flag-outline', label: 'Plans', href: '/budget/plans' },
  { tab: 'investments', icon: 'trending-up-outline', label: 'Investments', href: '/budget/investments' },
  { tab: 'yearly', icon: 'calendar-outline', label: 'Year', href: '/budget/year' },
];

/** Details: the section menu, or in a shared book its Investments tab. */
export default function Budget() {
  const { readOnly, canSee } = useSharing();
  if (readOnly) return canSee('investments') ? <InvestmentsScreen root /> : <PlansScreen root />;
  return <DetailsMenu />;
}

function DetailsMenu() {
  const router = useRouter();
  const go = (href: Href) => () => router.push(href);
  const { canSee } = useSharing();
  const sections = SECTIONS.filter((s) => canSee(s.tab));

  // With the open-landscape sidebar listing every section, this menu would
  // only duplicate it, so open the first section on top (pushed, so rotating
  // back to the tab bar still has the menu underneath).
  const { sidebar } = useLayout();
  useFocusEffect(
    useCallback(() => {
      const first = SECTIONS.find((s) => canSee(s.tab));
      if (sidebar && first) router.push(first.href);
    }, [sidebar, router, canSee]),
  );

  return (
    <Screen>
      <AppHeader title="Details" />

      <View className="mt-1">
        {sections.map((s) => (
          <MenuCard key={s.tab} icon={s.icon} label={s.label} onPress={go(s.href)} />
        ))}
        {sections.length === 0 ? (
          <Text className="py-8 text-center text-sm text-gray-400">
            Nothing else is shared with you in this book.
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
