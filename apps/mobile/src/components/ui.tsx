import type { ReactNode } from 'react';
import {
  Alert,
  Modal as RNModal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

/** Full-screen scrollable surface with the app's gray background. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-gray-50">
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        <View className="gap-4 p-4 pb-28">{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View className="rounded-2xl border border-gray-200 bg-white p-4">
      {title ? (
        <Text className="mb-3 text-sm font-semibold text-gray-900">{title}</Text>
      ) : null}
      {children}
    </View>
  );
}

export function StatCard({
  label,
  value,
  tone = 'default',
  sub,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'bad' | 'info';
  sub?: string;
}) {
  const toneColor =
    tone === 'good'
      ? 'text-emerald-600'
      : tone === 'bad'
        ? 'text-red-500'
        : tone === 'info'
          ? 'text-blue-600'
          : 'text-gray-900';
  return (
    <View className="flex-1 rounded-2xl border border-gray-200 bg-white p-4">
      <Text className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </Text>
      <Text className={`mt-1 text-xl font-semibold ${toneColor}`}>{value}</Text>
      {sub ? <Text className="mt-0.5 text-xs text-gray-400">{sub}</Text> : null}
    </View>
  );
}

export function EmptyText({ children }: { children: ReactNode }) {
  return <Text className="py-4 text-center text-sm text-gray-400">{children}</Text>;
}

/** Flex-based progress bar (pct is 0..1). */
export function ProgressBar({ pct, color }: { pct: number; color: string }) {
  return (
    <View className="h-2 flex-row overflow-hidden rounded-full bg-gray-100">
      <View style={{ flex: pct, backgroundColor: color }} />
      <View style={{ flex: 1 - pct }} />
    </View>
  );
}

/** Bottom-sheet modal used by all the add/edit forms. */
export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <RNModal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable className="flex-1 justify-end bg-black/40" onPress={onClose}>
        <Pressable
          className="rounded-t-3xl bg-white p-5 pb-10"
          onPress={() => {}}
        >
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-lg font-semibold text-gray-900">{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#9ca3af" />
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </RNModal>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-xs font-medium text-gray-500">{label}</Text>
      {children}
    </View>
  );
}

export function Input({ className = '', ...props }: TextInputProps & { className?: string }) {
  return (
    <TextInput
      placeholderTextColor="#9ca3af"
      className={`rounded-lg border border-gray-200 px-3 py-2.5 text-base text-gray-900 ${className}`}
      {...props}
    />
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  className = '',
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  className?: string;
}) {
  const bg =
    variant === 'primary'
      ? 'bg-brand'
      : variant === 'danger'
        ? 'bg-red-500'
        : 'border border-blue-200 bg-white';
  const fg =
    variant === 'primary'
      ? 'text-brand-dark'
      : variant === 'danger'
        ? 'text-white'
        : 'text-blue-600';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`items-center rounded-xl px-5 py-3 active:opacity-80 ${bg} ${disabled ? 'opacity-40' : ''} ${className}`}
    >
      <Text className={`text-base font-semibold ${fg}`}>{title}</Text>
    </Pressable>
  );
}

/** Round "+" header button used to open add sheets. */
export function AddButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      className="h-9 w-9 items-center justify-center rounded-full bg-brand active:opacity-80"
    >
      <Ionicons name="add" size={22} color="#1f2933" />
    </Pressable>
  );
}

/** Native confirm dialog → resolves true if the user confirms. */
export function confirmDelete(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert('Delete?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}
