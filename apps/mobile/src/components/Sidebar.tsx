import { useState, type ReactNode } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { BookTab } from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { BookSwitcherSheet } from './BookSwitcher';
import { Badge } from './ui';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useNotificationBadge, useSharing } from '@/lib/sharing';

type IconName = keyof typeof Ionicons.glyphMap;

// Mirrors the web app's Sidebar NAV (apps/web/src/components/Sidebar.tsx);
// icons match the Details menu cards.
const NAV: { href: Href & string; label: string; icon: IconName; tab: BookTab; badge?: string }[] = [
  { href: '/', label: 'Dashboard', icon: 'home-outline', tab: 'dashboard' },
  { href: '/budget/income', label: 'Income', icon: 'wallet-outline', tab: 'income' },
  { href: '/budget/expenses', label: 'Expenses', icon: 'receipt-outline', tab: 'expenses' },
  { href: '/budget/plans', label: 'Payment Plans', icon: 'flag-outline', tab: 'plans' },
  { href: '/budget/investments', label: 'Investments', icon: 'trending-up-outline', tab: 'investments' },
  { href: '/budget/year', label: 'Yearly', icon: 'calendar-outline', tab: 'yearly' },
];

// Modal routes (opened over a section) that shouldn't clear its highlight.
const MODAL_ROUTES = ['/add-menu', '/quick-action', '/profile', '/notifications'];

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}

/** Jump to a section, keeping the Details menu underneath so rotating back to
 *  the tab bar still has a working back button. The sections trim the stack
 *  back to [menu, section] themselves (lib/section-stack). */
function goSection(pathname: string, href: Href & string) {
  if (pathname === href) return;
  if (href === '/') router.navigate('/');
  else router.navigate(href, { withAnchor: true });
}

function NavRow({
  label,
  icon,
  badge,
  active,
  rail,
  onPress,
  trailing,
}: {
  label: string;
  icon: ReactNode;
  badge?: string;
  active?: boolean;
  /** Icons only; the label is kept for VoiceOver. */
  rail?: boolean;
  onPress: () => void;
  trailing?: ReactNode;
}) {
  if (rail) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!active }}
        // A style object, not a function: NativeWind's Pressable wrapper drops
        // function styles.
        className="active:opacity-70"
        style={{
          width: 48,
          height: 44,
          alignSelf: 'center',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 22, // pill, like the expanded rows
          backgroundColor: active ? colors.brand[50] : 'transparent',
          borderWidth: 1,
          borderColor: active ? colors.brand.DEFAULT : 'transparent',
        }}
      >
        {icon}
        {trailing}
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center gap-3 rounded-full border px-3 py-2 active:opacity-70 ${active ? 'border-brand bg-brand-50' : 'border-transparent'}`}
    >
      {icon}
      <Text
        className={`flex-1 text-sm font-medium ${active ? 'text-brand-700' : 'text-gray-600'}`}
        numberOfLines={1}
      >
        {label}
      </Text>
      {badge ? <Badge label={badge} /> : null}
      {trailing}
    </Pressable>
  );
}

function NavIcon({ name, active, rail }: { name: IconName; active?: boolean; rail?: boolean }) {
  return <Ionicons name={name} size={rail ? 22 : 18} color={active ? colors.brand.DEFAULT : colors.gray[600]} />;
}

/** Web-style navigation for the iPhone Duo's open screen, in place of the tab
 *  bar: the full sidebar in landscape, icons only (a rail) in portrait. The
 *  "+" sits apart from it (SidebarAddButton). */
export function Sidebar() {
  const current = usePathname();
  const [pathname, setPathname] = useState(current);
  if (current !== pathname && !MODAL_ROUTES.some((r) => current.startsWith(r))) {
    setPathname(current);
  }
  const store = useStore();
  const { rail, sidebarWidth } = useLayout();
  const unread = useNotificationBadge();
  // A shared book may leave tabs out.
  const { canSee, activeBook } = useSharing();
  const [booksOpen, setBooksOpen] = useState(false);

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left']}
      className="border-r border-gray-200 bg-white"
      style={{ width: sidebarWidth }}
    >
      {/* Clears the display's rounded top-left corner (the top inset is 0 in
          landscape) and centers the logo level with page titles and the clock. */}
      {rail ? (
        // The icon artwork has built-in padding, so it's drawn larger than 36pt.
        <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 12 }}>
          <Image
            source={require('../../assets/images/appIcon.png')}
            style={{ width: 56, height: 56 }}
            accessibilityLabel="Banking Book"
          />
        </View>
      ) : (
        <View style={{ paddingHorizontal: 24, paddingTop: 27, paddingBottom: 24 }}>
          <Image
            source={require('../../assets/images/logo.png')}
            style={{ width: 120, height: 27 }}
            resizeMode="contain"
          />
        </View>
      )}

      <View style={{ flex: 1, gap: rail ? 8 : 4, paddingHorizontal: rail ? 0 : 12 }}>
        {NAV.filter((item) => canSee(item.tab)).map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <NavRow
              key={item.href}
              label={item.label}
              icon={<NavIcon name={item.icon} active={active} rail={rail} />}
              badge={item.badge}
              active={active}
              rail={rail}
              onPress={() => goSection(pathname, item.href)}
            />
          );
        })}
      </View>

      {/* Profile's row centers level with the "+" beside it. */}
      <View style={{ gap: rail ? 8 : 4, paddingBottom: 16, paddingHorizontal: rail ? 0 : 12 }}>
        <NavRow
          label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
          icon={<NavIcon name="notifications-outline" rail={rail} />}
          rail={rail}
          onPress={() => router.push('/notifications')}
          trailing={
            unread === 0 ? null : rail ? (
              <View
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 8,
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: colors.negative,
                }}
              />
            ) : (
              <View className="h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1">
                <Text className="text-2xs font-bold text-white">{unread}</Text>
              </View>
            )
          }
        />
        {/* The user's own picture, and the arrow that opens the books they
            can switch between (a badge on the rail, beside it expanded). */}
        <NavRow
          label={activeBook ? `Profile, viewing ${activeBook.name}'s book` : 'Profile'}
          icon={store.user ? <Avatar name={store.user.avatar} size={rail ? 28 : 24} /> : null}
          rail={rail}
          onPress={() => router.push('/profile')}
          trailing={
            rail ? (
              // A badge on the avatar, so the row keeps its place beside "+".
              <Pressable
                onPress={() => setBooksOpen(true)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Switch banking book"
                className="active:opacity-60"
                style={{
                  position: 'absolute',
                  right: 4,
                  bottom: 2,
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.white,
                  borderWidth: 1,
                  borderColor: colors.gray[200],
                }}
              >
                <Ionicons name="chevron-down" size={12} color={colors.gray[600]} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => setBooksOpen(true)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Switch banking book"
                className="-my-1 rounded-full p-1 active:opacity-60"
              >
                <Ionicons name="chevron-down" size={16} color={colors.gray[500]} />
              </Pressable>
            )
          }
        />
      </View>
      <BookSwitcherSheet
        visible={booksOpen}
        onClose={() => setBooksOpen(false)}
        from={pathname}
      />
    </SafeAreaView>
  );
}
