import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useStore } from '@/lib/store';

/** Bell that opens the Notifications modal route. */
export function NotificationsBell() {
  const store = useStore();
  return (
    <Pressable onPress={() => router.push('/notifications')} hitSlop={8} className="relative p-1">
      <Ionicons name="notifications-outline" size={24} color="#374151" />
      {store.unreadCount > 0 ? (
        <View className="absolute -right-0.5 -top-0.5 h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1">
          <Text className="text-[10px] font-bold text-white">{store.unreadCount}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
