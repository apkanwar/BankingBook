import { router, type NativeStackHeaderItem, type NativeStackHeaderItemButton } from 'expo-router';
import { colors } from '@bankingbook/ui';

import { roundAvatarSource } from '@/components/Avatar';

/**
 * A native header with nothing of its own on show: screens draw their title
 * (DetailHeader etc.), and this only exists so iOS 27.1 puts its buttons in
 * the iPhone Duo's vertical bar, like Settings.
 */
export const BARE_NATIVE_HEADER = {
  headerTransparent: true,
  headerTitle: '',
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
  // Long-pressing back lists previous screens by title, and ours are blank.
  headerBackButtonMenuEnabled: false,
} as const;

/** The app's dark glass (glass.tsx's DARK_TINT, opaque) for bar buttons: the
 *  prominent style fills the glass with the tint and draws the icon white. */
const DARK_ITEM = { variant: 'prominent', tintColor: colors.iosLabel } as const;

type SFSymbolName = Extract<NativeStackHeaderItemButton['icon'], { type: 'sfSymbol' }>['name'];

/** A native SF Symbol bar button in the app's dark glass; iOS places it in
 *  the vertical bar. */
export function barButton(
  label: string,
  symbol: SFSymbolName,
  onPress: () => void,
  extra?: Partial<NativeStackHeaderItemButton>,
): NativeStackHeaderItemButton {
  return {
    type: 'button',
    label,
    icon: { type: 'sfSymbol', name: symbol },
    onPress,
    ...DARK_ITEM,
    ...extra,
  };
}

/** Pushed screens: a dark back button in place of the system one (which can't
 *  take the dark style). The swipe-back gesture still works without it. */
export const BACK_HEADER = {
  ...BARE_NATIVE_HEADER,
  headerBackVisible: false,
  unstable_headerLeftItems: () => [barButton('Back', 'chevron.backward', () => router.back())],
};

/** Native close (✕) for modals, placed in the vertical bar by iOS. */
export const NATIVE_CLOSE_HEADER = {
  ...BARE_NATIVE_HEADER,
  unstable_headerLeftItems: () => [barButton('Close', 'xmark', () => router.back())],
};

export type AddKind = 'expense' | 'income' | 'plan' | 'import';

/** The "+" menu's entries, shared by the Duo's bar button and the iPhone tab. */
export const ADD_ACTIONS: { kind: AddKind; label: string; symbol: SFSymbolName }[] = [
  { kind: 'expense', label: 'Add Expense', symbol: 'receipt' },
  { kind: 'income', label: 'Add Income', symbol: 'wallet.bifold' },
  { kind: 'plan', label: 'Create Plan', symbol: 'flag' },
  { kind: 'import', label: 'Import Transactions', symbol: 'icloud.and.arrow.up' },
];

/** The add route opens that form directly for a `kind`. */
export function openAdd(kind: AddKind) {
  router.push({ pathname: '/add-menu', params: { kind } });
}

/** Open landscape: tab screens get a bare native header so their own buttons
 *  (e.g. Expenses' select) go in the vertical bar; the sidebar has the rest and
 *  the "+" is SidebarAddButton at the bottom. Pushed screens keep a native
 *  back (`back`); sidebar sections don't. */
export function landscapeHeader(back = false) {
  return {
    ...(back ? BACK_HEADER : { ...BARE_NATIVE_HEADER, headerBackVisible: false }),
    headerShown: true,
  };
}

/** Root tab screens (Home, Details) folded: native profile and notifications
 *  buttons, which iOS places in the vertical bar, replacing AppHeader's. The
 *  "+" is the tab bar's, below Home/Details. */
export function rootHeader(avatar: string | undefined, unread: number) {
  return {
    ...BARE_NATIVE_HEADER,
    headerShown: true,
    unstable_headerRightItems: (): NativeStackHeaderItem[] => [
      avatar
        ? {
            type: 'button',
            label: 'Profile',
            icon: { type: 'image', source: roundAvatarSource(avatar), tinted: false },
            onPress: () => router.push('/profile'),
            ...DARK_ITEM,
          }
        : barButton('Profile', 'person.crop.circle', () => router.push('/profile')),
      barButton('Notifications', 'bell', () => router.push('/notifications'), {
        ...(unread > 0 ? { badge: { value: unread } } : null),
        accessibilityLabel: unread > 0 ? `Notifications, ${unread} unread` : 'Notifications',
      }),
    ],
  };
}
