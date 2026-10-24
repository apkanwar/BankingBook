import { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';

import { Card, EmptyText, Screen, Sheet, confirmDelete } from '@/components/ui';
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

export default function Notifications() {
  const store = useStore();
  const { nativeBack } = useLayout();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const hasAny = store.notifications.length > 0;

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

      {!hasAny ? (
        <Card>
          <EmptyText>You&apos;re all caught up.</EmptyText>
        </Card>
      ) : (
        store.notifications.map((n) => (
          <View key={n.id}>
            <Card>
              <View className="flex-row items-center gap-2">
                {!n.read ? <View className="h-2 w-2 rounded-full bg-blue-500" /> : null}
                <Text className="flex-1 text-sm font-medium text-gray-900">{n.title}</Text>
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
