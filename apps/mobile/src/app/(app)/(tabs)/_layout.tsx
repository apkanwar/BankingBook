import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { AddFab } from '@/components/AddFab';
import { SidebarAddButton } from '@/components/SidebarAddButton';
import { Sidebar } from '@/components/Sidebar';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useSharing } from '@/lib/sharing';
import { useSharedTabs } from '@/components/SharedTabScreen';
import { ADD_ACTIONS, openAdd, type AddKind } from '@/lib/native-header';
import { useTabMenu, type TabMenuItem } from '../../../../modules/vertical-bar';

const isAndroid = Platform.OS === 'android';

const ADD_TAB_MENU: TabMenuItem[] = ADD_ACTIONS.map(({ kind, label, symbol }) => ({
  id: kind,
  label,
  symbol,
}));
const onAddTabMenu = (id: string) => openAdd(id as AddKind);

const TAB = {
  home: { label: 'Home', sf: 'house.fill', md: 'home' },
  details: { label: 'Details', sf: 'chart.pie.fill', md: 'pie_chart' },
  plans: { label: 'Plans', sf: 'flag.fill', md: 'flag' },
  expenses: { label: 'Expenses', sf: 'receipt.fill', md: 'receipt_long' },
  investments: { label: 'Investments', sf: 'chart.line.uptrend.xyaxis', md: 'trending_up' },
} as const;

export default function TabsLayout() {
  // iPhone Duo open in landscape: web-style sidebar on the left and the native
  // tab bar hidden, with a lone "+" in the vertical bar. NativeTabs stays
  // mounted, so rotating keeps your place.
  const { sidebar, chrome } = useLayout();
  // A shared book is view-only: no "+" anywhere.
  const { readOnly } = useStore();
  // Regular iPhones and the folded Duo: the "+" tab opens a native menu of the
  // add actions, like the open Duo's "+" (SidebarAddButton).
  const tabMenu = !isAndroid && !readOnly && (chrome === 'native' || chrome === 'strip');
  useTabMenu(tabMenu ? ADD_TAB_MENU : null, onAddTabMenu);
  // Folded, react-native-screens' automatic content insets add the 24pt top
  // inset of a native header with nothing on show (its buttons are in the
  // vertical bar), and re-apply it whenever iOS lays out (e.g. opening the "+"
  // menu), shifting the page down. Screen handles the insets itself there.
  const ownInsets = chrome === 'strip';
  // A shared book gets one tab per part it shares (Payment Plans, Expenses,
  // Investments, in that order; see SharedTabScreen) in place of Home and
  // Details, plus a third tab when all three are shared. Keyed on the book,
  // so switching books starts every tab stack again from the first tab.
  const { activeBook } = useSharing();
  const shared = useSharedTabs();
  const first = activeBook && shared[0] ? TAB[shared[0] as keyof typeof TAB] : TAB.home;
  const next = activeBook ? (shared[1] ? TAB[shared[1] as keyof typeof TAB] : null) : TAB.details;
  const third = activeBook && shared[2] ? TAB[shared[2] as keyof typeof TAB] : null;

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {sidebar ? <Sidebar /> : null}
      <View style={{ flex: 1 }}>
        <NativeTabs key={activeBook?.ownerId ?? 'mine'} hidden={sidebar}>
          <NativeTabs.Trigger name="(home)" disableAutomaticContentInsets={ownInsets}>
            <NativeTabs.Trigger.Label>{first.label}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={first.sf} md={first.md} />
          </NativeTabs.Trigger>

          <NativeTabs.Trigger name="budget" disableAutomaticContentInsets={ownInsets} hidden={!next}>
            <NativeTabs.Trigger.Label>{(next ?? TAB.details).label}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={(next ?? TAB.details).sf} md={(next ?? TAB.details).md} />
          </NativeTabs.Trigger>

          <NativeTabs.Trigger name="third" disableAutomaticContentInsets={ownInsets} hidden={!third}>
            <NativeTabs.Trigger.Label>{(third ?? TAB.investments).label}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={(third ?? TAB.investments).sf} md={(third ?? TAB.investments).md} />
          </NativeTabs.Trigger>

          {/* iOS only: a `role="search"` + tab that opens the Add menu (`disabled`
              keeps the native side from switching tabs while still emitting
              `tabPress`). iOS 27 centers it with the other tabs, so our
              react-native-screens patch (patches/) marks it prominent, which splits
              it off to the right as on iOS 26. Android uses the floating <AddFab />
              instead — the native search role renders as a stray shape there, so we
              omit it entirely. */}
          {isAndroid ? null : (
            <NativeTabs.Trigger
              name="add"
              role="search"
              // Folded, iOS puts the prominent "+" below Home/Details in the
              // vertical bar, as its own circle.
              disabled
              hidden={readOnly}
              listeners={{ tabPress: () => router.push('/add-menu') }}
            >
              <NativeTabs.Trigger.Label>Add</NativeTabs.Trigger.Label>
              <NativeTabs.Trigger.Icon sf="plus" md="add" />
            </NativeTabs.Trigger>
          )}
        </NativeTabs>

        {isAndroid && !readOnly ? <AddFab /> : null}
      </View>

      {isAndroid || readOnly ? null : <SidebarAddButton />}
    </View>
  );
}
