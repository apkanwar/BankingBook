import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Ionicons } from '@expo/vector-icons';
import { FloatingActionButton, SmallFloatingActionButton, Host, Icon } from '@expo/ui/jetpack-compose';

import { ExpenseFormModal } from './ExpenseFormModal';
import { IncomeFormModal } from './IncomeFormModal';
import { PlanFormModal } from './PlanModals';
import { ImportSheet } from './ImportSheet';

// @expo/ui is a native module; fall back to a plain RN button if it isn't in the build.
const HAS_EXPO_UI = !!requireOptionalNativeModule('ExpoUI');

type IconName = keyof typeof Ionicons.glyphMap;
type Kind = 'expense' | 'income' | 'plan' | 'import' | null;

function Row({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-xl px-3 py-3 active:bg-gray-100"
    >
      <Ionicons name={icon} size={18} color="#1f2933" />
      <Text className="text-base font-medium text-gray-900">{label}</Text>
    </Pressable>
  );
}

/**
 * Floating action button for Android (iOS uses the native search-style + tab).
 * Uses the Material 3 Jetpack Compose FAB when @expo/ui is available, otherwise a
 * plain RN circle. Tapping it opens a menu; choosing an action opens that sheet.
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
          }}
          className="rounded-2xl border border-gray-200 bg-white p-1.5 shadow-lg"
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
        {HAS_EXPO_UI ? (
          <Host matchContents>
            <SmallFloatingActionButton onClick={() => setOpen((o) => !o)} containerColor="#1c1c1ed6">
              <FloatingActionButton.Icon>
                <Icon source={require('../assets/add.xml')} tint="#FFF" size={24} />
              </FloatingActionButton.Icon>
            </SmallFloatingActionButton>
          </Host>
        ) : (
          <Pressable
            onPress={() => setOpen((o) => !o)}
            android_ripple={{ color: 'rgba(0,0,0,0.2)', borderless: true }}
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: '#f5b301',
              alignItems: 'center',
              justifyContent: 'center',
              elevation: 8,
            }}
          >
            <Ionicons name={open ? 'close' : 'add'} size={28} color="#1f2933" />
          </Pressable>
        )}
      </View>

      {kind === 'expense' ? <ExpenseFormModal visible onClose={() => setKind(null)} /> : null}
      {kind === 'income' ? <IncomeFormModal visible onClose={() => setKind(null)} /> : null}
      {kind === 'plan' ? <PlanFormModal visible onClose={() => setKind(null)} /> : null}
      {kind === 'import' ? <ImportSheet visible onClose={() => setKind(null)} /> : null}
    </>
  );
}
