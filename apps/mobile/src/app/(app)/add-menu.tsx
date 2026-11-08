import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { GlassSurface, DARK_TINT } from '@/components/glass';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { IncomeFormModal } from '@/components/IncomeFormModal';
import { PlanFormModal } from '@/components/PlanModals';
import { ImportSheet } from '@/components/ImportSheet';
import { ContributionSheet, InvestmentAccountSheet } from '@/components/InvestmentForms';
import { useLayout } from '@/lib/layout';

type IconName = keyof typeof Ionicons.glyphMap;
type Kind = 'expense' | 'income' | 'plan' | 'import' | 'contribution' | 'account' | null;

function MenuRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-white/10"
    >
      <Ionicons name={icon} size={18} color={colors.white} />
      <Text className="text-base font-medium text-white">{label}</Text>
    </Pressable>
  );
}

export default function AddModal() {
  const insets = useSafeAreaInsets();
  const { inStrip, addButton, besideAdd } = useLayout();
  // `kind` param (home-screen quick actions and the native "+" menus link here)
  // skips the menu and opens that form directly.
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<Kind>(
    params.kind === 'expense' ||
      params.kind === 'income' ||
      params.kind === 'plan' ||
      params.kind === 'import' ||
      params.kind === 'contribution'
      ? params.kind
      : null,
  );
  const close = () => router.back();

  if (kind === 'expense') return <ExpenseFormModal visible onClose={close} />;
  if (kind === 'income') return <IncomeFormModal visible onClose={close} />;
  if (kind === 'plan') return <PlanFormModal visible onClose={close} />;
  if (kind === 'import') return <ImportSheet visible onClose={close} />;
  if (kind === 'contribution')
    return <ContributionSheet visible onClose={close} onAddAccount={() => setKind('account')} />;
  if (kind === 'account') return <InvestmentAccountSheet visible onClose={close} />;

  // The options menu, anchored above the + (search) tab at the bottom-right,
  // or on the iPhone Duo beside its + on the side, bottoms aligned.
  const anchor = inStrip
    ? { right: besideAdd, bottom: addButton.bottom }
    : { right: insets.right + 12, bottom: insets.bottom + 72 };
  return (
    <Pressable className="flex-1" onPress={close}>
      <View style={{ position: 'absolute', ...anchor }}>
        <Pressable onPress={() => {}}>
          <GlassSurface colorScheme="dark" tintColor={DARK_TINT} style={{ borderRadius: 22, width: 220 }}>
            <View className="p-1.5">
              <MenuRow icon="receipt-outline" label="Add Expense" onPress={() => setKind('expense')} />
              <MenuRow icon="wallet-outline" label="Add Income" onPress={() => setKind('income')} />
              <MenuRow icon="flag-outline" label="Create Plan" onPress={() => setKind('plan')} />
              <MenuRow icon="trending-up-outline" label="Add Contribution" onPress={() => setKind('contribution')} />
              <MenuRow icon="cloud-upload-outline" label="Import Transactions" onPress={() => setKind('import')} />
            </View>
          </GlassSurface>
        </Pressable>
      </View>
    </Pressable>
  );
}
