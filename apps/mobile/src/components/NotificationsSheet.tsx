import { Pressable, Text, View } from 'react-native';

import { Sheet, EmptyText, confirmDelete } from './ui';
import { useStore } from '@/lib/store';

export function NotificationsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const store = useStore();
  const hasAny = store.notifications.length > 0;

  return (
    <Sheet visible={visible} onClose={onClose} title="Notifications">
      <View className="mb-3 flex-row gap-4">
        <Pressable disabled={!hasAny} onPress={store.markAllRead}>
          <Text className={`text-sm font-medium ${hasAny ? 'text-blue-600' : 'text-gray-300'}`}>
            Mark all as read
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
        <EmptyText>You&apos;re all caught up.</EmptyText>
      ) : (
        <View className="max-h-96">
          {store.notifications.map((n) => (
            <View
              key={n.id}
              className={`border-b border-gray-100 py-2.5 ${n.read ? 'opacity-50' : ''}`}
            >
              <View className="flex-row items-center gap-2">
                {!n.read ? <View className="h-2 w-2 rounded-full bg-blue-500" /> : null}
                <Text className="flex-1 text-sm font-medium text-gray-900">{n.title}</Text>
                <Text className="text-xs text-gray-400">{n.date.slice(5)}</Text>
              </View>
              {n.body ? <Text className="mt-0.5 text-sm text-gray-500">{n.body}</Text> : null}
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}
