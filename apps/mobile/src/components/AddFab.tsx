import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FloatingActionButton, SmallFloatingActionButton, Host, Icon } from '@expo/ui/jetpack-compose';
import { colors } from '@bankingbook/ui';

import { ExpenseFormModal } from './ExpenseFormModal';
import { IncomeFormModal } from './IncomeFormModal';
import { PlanFormModal } from './PlanModals';
import { ImportSheet } from './ImportSheet';

type IconName = keyof typeof Ionicons.glyphMap;
type Kind = 'expense' | 'income' | 'plan' | 'import' | null;

function Row({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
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

/**
 * Floating action button for Android (iOS uses the native search-style + tab).
 * The Material 3 Jetpack Compose FAB (@expo/ui). Tapping it opens a menu;
 * choosing an action opens that sheet.
 */
export function AddFab() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>(null);
  const pick = (k: Exclude<Kind, null>) => {
    setOpen(false);
    setKind(k);
  };

  return (
    <>
      {open ? (
        <Pressable
          onPress={() => setOpen(false)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 }}
        />
      ) : null}

      {open ? (
        <View
          style={{
            position: 'absolute',
            right: insets.right + 16,
            bottom: insets.bottom + 150,
            width: 210,
            zIndex: 21,
            elevation: 10,
            // Dark like the FAB and the iOS "+" menus.
            backgroundColor: colors.iosLabel,
            borderColor: 'rgba(255,255,255,0.12)',
          }}
          className="rounded-2xl border p-1.5 shadow-lg"
        >
          <Row icon="receipt-outline" label="Add Expense" onPress={() => pick('expense')} />
          <Row icon="wallet-outline" label="Add Income" onPress={() => pick('income')} />
          <Row icon="flag-outline" label="Create Plan" onPress={() => pick('plan')} />
          <Row icon="cloud-upload-outline" label="Import Transactions" onPress={() => pick('import')} />
        </View>
      ) : null}

      <View
        style={{ position: 'absolute', right: insets.right + 16, bottom: insets.bottom + 100, zIndex: 22 }}
      >
        <Host matchContents>
          <SmallFloatingActionButton onClick={() => setOpen((o) => !o)} containerColor="#1c1c1ed6">
            <FloatingActionButton.Icon>
              <Icon source={require('../assets/add.xml')} tint={colors.white} size={24} />
            </FloatingActionButton.Icon>
          </SmallFloatingActionButton>
        </Host>
      </View>

      {kind === 'expense' ? <ExpenseFormModal visible onClose={() => setKind(null)} /> : null}
      {kind === 'income' ? <IncomeFormModal visible onClose={() => setKind(null)} /> : null}
      {kind === 'plan' ? <PlanFormModal visible onClose={() => setKind(null)} /> : null}
      {kind === 'import' ? <ImportSheet visible onClose={() => setKind(null)} /> : null}
    </>
  );
}
