import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { GlassSurface, DARK_TINT } from './glass';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useInvestments } from '@/lib/investments';

const PILL = 44; // shared size for the profile + bell circles

export function AppHeader({ title }: { title?: string }) {
  const store = useStore();
  const inv = useInvestments();
  // Over-contribution warnings count in the badge while they hold.
  const badge = store.unreadCount + inv.alerts.length;
  const user = store.user;
  // The open-screen sidebar has its own Profile and Notifications rows; folded,
  // native buttons in the vertical bar replace both circles (see
  // native-header's rootHeader).
  const { sidebar, chrome } = useLayout();
  const hidePills = sidebar || chrome === 'strip';

  return (
    <View className={`gap-3 ${hidePills ? '' : 'mt-1'}`}>
      {hidePills ? null : (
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
                  <Ionicons name="notifications-outline" size={22} color={colors.white} />
                </View>
              </GlassSurface>
            </Pressable>
            {badge > 0 ? (
              <View className="absolute -right-0.5 -top-0.5 h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1">
                <Text className="text-3xs font-bold text-white">{badge}</Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {title ? <Text className="text-3xl font-bold text-gray-900 text-center">{title}</Text> : null}
    </View>
  );
}
