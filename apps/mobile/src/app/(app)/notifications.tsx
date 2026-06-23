import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Card, EmptyText, Screen, confirmDelete } from '@/components/ui';
import { GlassCloseButton } from '@/components/glass';
import { useStore } from '@/lib/store';

export default function Notifications() {
  const store = useStore();
  const hasAny = store.notifications.length > 0;

  return (
    <Screen modal>
      <View className="flex-row items-center">
        <GlassCloseButton onPress={() => router.back()} />
        <Text className="flex-1 text-center text-2xl font-bold text-gray-900">Notifications</Text>
        <View className="w-10" />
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
    </Screen>
  );
}
