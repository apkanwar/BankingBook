import { Image, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { GlassSurface, DARK_TINT } from './glass';
import { useStore } from '@/lib/store';

const PILL = 44; // shared size for the profile + bell circles

/**
 * Top app header: a dark liquid-glass profile circle (opens Profile) on the left
 * and a matching dark glass bell (opens Notifications) on the right, with an
 * optional screen title. Both are icon-only circles of equal size.
 */
export function AppHeader({ title }: { title?: string }) {
  const store = useStore();
  const user = store.user;
  const initial = (user?.name ?? '?').charAt(0).toUpperCase();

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
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} className="h-10 w-10 rounded-full" />
              ) : (
                <Text className="text-base font-semibold text-white">{initial}</Text>
              )}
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
