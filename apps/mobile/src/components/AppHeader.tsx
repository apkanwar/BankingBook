import type { ReactElement } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Button as SwiftButton, Host, Menu, RNHostView } from '@expo/ui/swift-ui';
import { accessibilityHint, accessibilityLabel } from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { GlassSurface, DARK_TINT } from './glass';
import { SharedBookBanner } from './SharedBookBanner';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useNotificationBadge, useSharing } from '@/lib/sharing';
import { useOpenBook } from '@/lib/book-nav';

const PILL = 44; // shared size for the profile + bell circles

export function AppHeader({ title }: { title?: string }) {
  const store = useStore();
  const badge = useNotificationBadge();
  const user = store.user;
  // The open-screen sidebar has its own Profile and Notifications rows; folded,
  // native buttons in the vertical bar replace both circles (see
  // native-header's rootHeader).
  const { sidebar, chrome } = useLayout();
  const hidePills = sidebar || chrome === 'strip';
  // Long-press the picture to switch books, once any are shared with me.
  const { books } = useSharing();
  const circle = (
    <GlassSurface
      colorScheme="dark"
      tintColor={DARK_TINT}
      style={{ width: PILL, height: PILL, borderRadius: 999 }}
    >
      <View className="flex-1 items-center justify-center">
        {user ? <Avatar name={user.avatar} size={32} /> : null}
      </View>
    </GlassSurface>
  );

  return (
    <View className={`gap-3 ${hidePills ? '' : 'mt-1'}`}>
      {hidePills ? null : (
        <View className="flex-row items-center justify-between">
          {/* Profile circle (icon only). Long-press switches books once any
              are shared with me: a native menu on iOS, like the "+". */}
          {Platform.OS === 'ios' && books.length > 0 ? (
            <BookSwitchMenu circle={circle} />
          ) : (
            <Pressable
              onPress={() => router.push('/profile')}
              onLongPress={books.length > 0 ? () => router.push('/book-menu') : undefined}
              accessibilityLabel="Profile"
              accessibilityHint={books.length > 0 ? 'Long-press to switch books' : undefined}
              className="active:opacity-70"
            >
              {circle}
            </Pressable>
          )}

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
      <SharedBookBanner />
    </View>
  );
}

/** iOS: tap opens Profile, long-press shows a native menu of books (SwiftUI
 *  Menu with a primary action), the same kind of menu as the "+". */
function BookSwitchMenu({ circle }: { circle: ReactElement }) {
  const sharing = useSharing();
  const openBook = useOpenBook();
  const activeId = sharing.activeBook?.ownerId ?? null;
  const books = [
    { ownerId: null as string | null, name: 'My Book' },
    ...sharing.books.map((b) => ({ ownerId: b.ownerId as string | null, name: b.name })),
  ];
  return (
    <Host style={{ width: PILL, height: PILL }} matchContents>
      <Menu
        onPrimaryAction={() => router.push('/profile')}
        modifiers={[accessibilityLabel('Profile'), accessibilityHint('Long-press to switch books')]}
        label={
          <RNHostView matchContents>
            <View pointerEvents="none">{circle}</View>
          </RNHostView>
        }
      >
        {books.map((b) => (
          <SwiftButton
            key={b.ownerId ?? 'mine'}
            label={b.ownerId === null ? 'My Book' : b.name}
            systemImage={b.ownerId === activeId ? 'checkmark' : undefined}
            onPress={() => openBook(b.ownerId)}
          />
        ))}
      </Menu>
    </Host>
  );
}
