import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { AddFab } from '@/components/AddFab';
import { SidebarAddButton } from '@/components/SidebarAddButton';
import { Sidebar } from '@/components/Sidebar';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { ADD_ACTIONS, openAdd, type AddKind } from '@/lib/native-header';
import { useTabMenu, type TabMenuItem } from '../../../../modules/vertical-bar';

const isAndroid = Platform.OS === 'android';

const ADD_TAB_MENU: TabMenuItem[] = ADD_ACTIONS.map(({ kind, label, symbol }) => ({
  id: kind,
  label,
  symbol,
}));
const onAddTabMenu = (id: string) => openAdd(id as AddKind);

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

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {sidebar ? <Sidebar /> : null}
      <View style={{ flex: 1 }}>
        <NativeTabs hidden={sidebar}>
          <NativeTabs.Trigger name="(home)" disableAutomaticContentInsets={ownInsets}>
            <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
          </NativeTabs.Trigger>

          <NativeTabs.Trigger name="budget" disableAutomaticContentInsets={ownInsets}>
            <NativeTabs.Trigger.Label>Details</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="chart.pie.fill" md="pie_chart" />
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
