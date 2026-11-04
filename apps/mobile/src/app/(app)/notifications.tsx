import { useEffect, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Button, Card, EmptyText, Screen, Sheet, confirmDelete } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { NotificationTitle } from '@/components/NotificationTitle';
import { GlassCloseButton, GlassIconButton } from '@/components/glass';
import { ensureNotificationPermission, useNotificationSettings } from '@/lib/reminders';
import { useLayout } from '@/lib/layout';
import { barButton } from '@/lib/native-header';
import { useStore } from '@/lib/store';

function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { settings, setSetting } = useNotificationSettings();

  // Turning any reminder on needs OS notification permission first.
  const toggle = (key: keyof typeof settings) => async (on: boolean) => {
    if (on && !(await ensureNotificationPermission())) {
      Alert.alert(
        'Notifications are off',
        'Allow notifications for this app in Settings to get reminders.',
      );
      return;
    }
    setSetting(key, on);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Notification Settings">
      <ToggleRow
        title="Bill Reminders"
        description="A heads-up at 9 AM the day before a recurring bill is due."
        value={settings.billReminders}
        onChange={toggle('billReminders')}
      />
      <ToggleRow
        title="Trip Reminders"
        description="A heads-up at 9 AM the day before a payment plan's trip window begins."
        value={settings.tripReminders}
        onChange={toggle('tripReminders')}
      />
    </Sheet>
  );
}

function ToggleRow({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between py-2">
      <View className="flex-1 pr-4">
        <Text className="text-base font-medium text-gray-900">{title}</Text>
        <Text className="mt-0.5 text-sm text-gray-500">{description}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: '#10B981', false: '#e5e7eb' }} />
    </View>
  );
}

/** The savings plan recommendation, pinned above the inbox until applied. */
function SavingsAdviceCard() {
  const store = useStore();
  const { showToast } = useToast();
  const advice = store.savingsAdvice;
  if (!advice) return null;
  const ahead = advice.tone === 'ahead';
  return (
    <View
      className={`rounded-2xl border p-4 ${
        ahead ? 'border-emerald-200 bg-emerald-50' : 'border-brand-200 bg-brand-50'
      }`}
    >
      <View className="flex-row items-center gap-2">
        <Ionicons name="wallet-outline" size={16} color={ahead ? '#059669' : '#0064DE'} />
        <Text
          className={`flex-1 text-sm font-semibold ${ahead ? 'text-emerald-800' : 'text-brand-800'}`}
        >
          {advice.title}
        </Text>
      </View>
      <Text className={`mt-1 text-sm ${ahead ? 'text-emerald-800' : 'text-brand-800'}`}>
        {advice.body}
      </Text>
      <Text className={`mt-2 text-xs ${ahead ? 'text-emerald-700' : 'text-brand-700'}`}>
        {advice.currentPercent}% → {advice.suggestedPercent}% savings
      </Text>
      <View className="mt-3">
        <Button
          title={`Apply ${advice.suggestedPercent}%`}
          variant="secondary"
          onPress={() => {
            store.applySavingsCatchUp();
            showToast({
              message: `Savings plan applied — ${advice.suggestedPercent}% for the rest of the year.`,
            });
          }}
        />
      </View>
    </View>
  );
}

export default function Notifications() {
  const store = useStore();
  const { nativeBack } = useLayout();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const hasAny = store.notifications.length > 0;

  // Opening Notifications counts as seeing the savings plan: the toast and its
  // badge clear, the card below stays until the plan is applied.
  const { savingsAdvice, savingsAdviceDismissed, dismissSavingsAdvice } = store;
  const adviceKey = savingsAdvice ? savingsAdvice.key : null;
  useEffect(() => {
    if (adviceKey && !savingsAdviceDismissed) dismissSavingsAdvice();
    // Keyed on the recommendation; the store's callbacks change every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adviceKey, savingsAdviceDismissed]);

  return (
    <Screen modal>
      {/* In the vertical bar beside the native ✕, where it exists. */}
      {nativeBack ? (
        <Stack.Screen
          options={{
            unstable_headerRightItems: () => [
              barButton('Notification Settings', 'gearshape', () => setSettingsOpen(true)),
            ],
          }}
        />
      ) : null}
      <View className="flex-row items-center">
        {/* A native ✕ replaces it in the vertical bar (see (app)/_layout). */}
        {nativeBack ? (
          <View className="w-10" />
        ) : (
          <GlassCloseButton onPress={() => router.back()} />
        )}
        <Text className="flex-1 text-center text-2xl font-bold text-gray-900">Notifications</Text>
        {nativeBack ? (
          <View className="w-10" />
        ) : (
          <GlassIconButton icon="settings-outline" onPress={() => setSettingsOpen(true)} />
        )}
      </View>

      <View className="mt-2 flex-row justify-between">
        <Pressable disabled={!hasAny} onPress={store.markAllRead}>
          <Text className={`text-sm font-medium ${hasAny ? 'text-blue-600' : 'text-gray-300'}`}>
            Mark All as Read
          </Text>
        </Pressable>
        <Pressable
          disabled={!hasAny}
          onPress={async () => {
            if (await confirmDelete('Clear all notifications?')) store.clearAll();
          }}
        >
          <Text className={`text-sm font-medium ${hasAny ? 'text-red-600' : 'text-gray-300'}`}>
            Clear all
          </Text>
        </Pressable>
      </View>

      <SavingsAdviceCard />

      {!hasAny && !store.savingsAdvice ? (
        <Card>
          <EmptyText>You&apos;re all caught up.</EmptyText>
        </Card>
      ) : (
        store.notifications.map((n) => (
          <View key={n.id}>
            <Card>
              <View className="flex-row items-center gap-2">
                {!n.read ? <View className="h-2 w-2 rounded-full bg-blue-500" /> : null}
                <Text className="flex-1 text-sm font-medium text-gray-900">
                  <NotificationTitle title={n.title} />
                </Text>
                <Text className="text-xs text-gray-400">{n.date.slice(5)}</Text>
              </View>
              {n.body ? <Text className="mt-0.5 text-sm text-gray-500">{n.body}</Text> : null}
            </Card>
          </View>
        ))
      )}

      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Screen>
  );
}
