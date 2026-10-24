import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVerticalBar } from '../../modules/vertical-bar';

// Layout tiers for every screen the app runs on, sized around the iPhone Duo:
//
//   state              window (pt)  nav                 content*  tier
//   folded portrait    466×678      tabs in strip       ~385      compact
//   open portrait      669×951      icon rail           ~593      wide
//   open landscape     951×669      sidebar             ~630      wide
//   regular iPhone     ~402×874     native tabs         ~402      compact
//
//   Landscape is only allowed on the open screen (modules/vertical-bar).
//
//   * window minus the sidebar and safe-area insets. On the Duo the right
//     inset includes iOS 27.1's vertical bar (~80pt), so tiers are decided on
//     content width, never the raw window width.

/** Width of the open-landscape sidebar (the web app's `w-60`). */
export const SIDEBAR_WIDTH = 240;
/** Width of the icons-only sidebar used on the open screen in portrait. */
export const SIDEBAR_RAIL_WIDTH = 76;
/** Widest a screen's content column gets before it's centered. */
export const MAX_CONTENT = 1100;
/** The open-screen "+" button (see SidebarAddButton). */
export const ADD_BUTTON_SIZE = 48;
/** Where iOS 27.1 centers the vertical bar's contents (clock, bar buttons, tab
 *  bar): measured at 48.5pt from the screen's right edge, folded and open. */
export const VERTICAL_BAR_CENTER = 48.5;
/** Gap between the bottom inset and the Duo's bars, "+" button and toast. */
export const DUO_BOTTOM_GAP = 12;
/** Open landscape: top padding that puts page titles level with the sidebar
 *  logo and the vertical bar's clock (both centered ~40pt down). */
export const SIDEBAR_TITLE_TOP = 24;
/** Content width at which grids go multi-column. */
const WIDE_CONTENT = 560;

/** RN Modals lock to portrait on iPhone unless told otherwise. */
export const SUPPORTED_ORIENTATIONS: ('portrait' | 'landscape-left' | 'landscape-right')[] = [
  'portrait',
  'landscape-left',
  'landscape-right',
];

export type Tier = 'compact' | 'wide';

/** Which navigation chrome the screen gets:
 *  - `native`: regular iPhones; NativeTabs' tab bar at the bottom.
 *  - `strip`: Duo folded; the same tab bar, placed by iOS in its 27.1
 *    trailing vertical bar.
 *  - `sidebar`: Duo open; the tab bar hidden for a web-style sidebar (full in
 *    landscape, icons only in portrait) and a lone app-drawn "+". iOS's
 *    native bar can't split "+" off on the open screen. */
export type Chrome = 'native' | 'strip' | 'sidebar';
export type Responsive<T> = { compact: T; wide?: T };

/** The value for the current tier, falling back to `compact`. */
export function pick<T>(tier: Tier, value: Responsive<T>): T {
  return tier === 'wide' ? (value.wide ?? value.compact) : value.compact;
}

export function useLayout({ modal }: { modal?: boolean } = {}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const landscape = width > height;
  // Only the Duo's open screen is 600pt+ on its short side; regular iPhones
  // (≤440) never are, so they keep the tab bar in any orientation.
  const open = Math.min(width, height) >= 600;
  const sidebar = open;
  // Portrait leaves too little width for the full sidebar beside the content.
  const rail = sidebar && !landscape;
  const { edge } = useVerticalBar();
  const chrome: Chrome = sidebar ? 'sidebar' : edge ? 'strip' : 'native';
  // The "+" is on the side when folded (native tab bar, vertical bar) and on
  // the open screen (SidebarAddButton); menus and toasts line up beside it.
  // In the vertical bar it's on the bar's own center line; open portrait has
  // no vertical bar, so it sits in the bottom-right corner.
  const inStrip = chrome === 'strip' || chrome === 'sidebar';
  const hasBar = insets.right >= ADD_BUTTON_SIZE;
  const addButton = {
    right: hasBar ? VERTICAL_BAR_CENTER - ADD_BUTTON_SIZE / 2 : 16,
    bottom: insets.bottom + DUO_BOTTOM_GAP,
    /** Center line from the right edge, for content that sizes itself. */
    centerRight: hasBar ? VERTICAL_BAR_CENTER : 16 + ADD_BUTTON_SIZE / 2,
  };
  /** Right edge for a menu or toast beside the "+" (clear of the vertical bar). */
  const besideAdd = Math.max(insets.right, addButton.right + ADD_BUTTON_SIZE) + 8;
  const sidebarWidth = !sidebar || modal ? 0 : rail ? SIDEBAR_RAIL_WIDTH : SIDEBAR_WIDTH;
  const contentWidth = width - sidebarWidth - insets.left - insets.right;
  const tier: Tier = contentWidth >= WIDE_CONTENT ? 'wide' : 'compact';
  return {
    width,
    height,
    insets,
    landscape,
    sidebar,
    rail,
    /** Pushed screens' back button is native, in iOS 27.1's vertical bar:
     *  folded and open landscape (open portrait has no vertical bar, so a
     *  native header would sit on top of the content). */
    nativeBack: chrome === 'strip' || (sidebar && landscape),
    chrome,
    besideAdd,
    inStrip,
    /** Where the "+" sits in the vertical bar; menus and toasts line up with it. */
    addButton,
    sidebarWidth,
    contentWidth,
    tier,
    wide: tier === 'wide',
    /** Short screens (folded Duo, landscape, iPhone SE) get denser chrome. */
    short: height < 720,
    /** Sheets become centered dialogs once the window is tablet-wide. */
    dialogSheets: width >= 600,
  };
}
