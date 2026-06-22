import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NotificationsSheet } from './NotificationsSheet';
import { useStore } from '@/lib/store';

/** Self-contained notifications bell (badge + sheet) for any screen header. */
export function NotificationsBell() {
  const store = useStore();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} className="relative p-1">
        <Ionicons name="notifications-outline" size={24} color="#374151" />
        {store.unreadCount > 0 ? (
          <View className="absolute -right-0.5 -top-0.5 h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1">
            <Text className="text-[10px] font-bold text-white">{store.unreadCount}</Text>
          </View>
        ) : null}
      </Pressable>
      <NotificationsSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
