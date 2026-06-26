import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Avatar } from './Avatar';
import { GlassSurface, DARK_TINT } from './glass';
import { useStore } from '@/lib/store';

const PILL = 44; // shared size for the profile + bell circles

export function AppHeader({ title }: { title?: string }) {
  const store = useStore();
  const user = store.user;

  return (
    <View className="mt-1 gap-3">
      <View className="flex-row items-center justify-between">
        {/* Profile circle (icon only) */}
        <Pressable onPress={() => router.push('/profile')} className="active:opacity-70">
          <GlassSurface
            colorScheme="dark"
            tintColor={DARK_TINT}
            style={{ width: PILL, height: PILL, borderRadius: 999 }}
          >
            <View className="flex-1 items-center justify-center">
              {user ? <Avatar name={user.avatar} size={32} /> : null}
            </View>
          </GlassSurface>
        </Pressable>

        {/* Notifications bell (badge outside the glass so it isn't clipped) */}
        <View style={{ width: PILL, height: PILL }}>
          <Pressable
            onPress={() => router.push('/notifications')}
            className="flex-1 active:opacity-70"
          >
            <GlassSurface
              colorScheme="dark"
              tintColor={DARK_TINT}
              style={{ flex: 1, borderRadius: 999 }}
            >
              <View className="flex-1 items-center justify-center">
                <Ionicons name="notifications-outline" size={22} color="#ffffff" />
              </View>
            </GlassSurface>
          </Pressable>
          {store.unreadCount > 0 ? (
            <View className="absolute -right-0.5 -top-0.5 h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1">
              <Text className="text-[10px] font-bold text-white">{store.unreadCount}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {title ? <Text className="text-3xl font-bold text-gray-900 text-center">{title}</Text> : null}
    </View>
  );
}
