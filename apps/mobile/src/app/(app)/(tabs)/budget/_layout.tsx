import { Stack } from 'expo-router';

import { useLayout } from '@/lib/layout';
import { BACK_HEADER, landscapeHeader, rootHeader } from '@/lib/native-header';
import { useStore } from '@/lib/store';
import { useInvestments } from '@/lib/investments';

// The Details menu stays under any section opened from the sidebar, so the
// tab bar's back button still leads to it after rotating out of landscape.
export const unstable_settings = { anchor: 'index' };

export default function BudgetLayout() {
  // Screens draw their own title (DetailHeader). Where iOS 27.1's vertical bar
  // exists (folded, open landscape), every screen gets a bare native header so
  // iOS puts its buttons in the bar, like Settings: a back button on pushed
  // screens, and folded, the "+" everywhere plus profile / notifications on the
  // menu (open, the "+" is SidebarAddButton at the bottom).
  // In open landscape the sidebar reaches the sections, so only plan detail
  // gets a back button there.
  const { chrome, nativeBack } = useLayout();
  const store = useStore();
  const alerts = useInvestments().alerts.length;
  return (
    <Stack
      screenOptions={({ route }) => {
        if (!nativeBack) return { headerShown: false };
        if (chrome !== 'strip') {
          // Only screens with bar buttons get a header: Expenses (select) and
          // plan detail (back).
          if (route.name === 'expenses') return landscapeHeader();
          if (route.name === 'plans/[id]') return landscapeHeader(true);
          return { headerShown: false };
        }
        if (route.name === 'index') return rootHeader(store.user?.avatar, store.unreadCount + alerts);
        return { ...BACK_HEADER, headerShown: true };
      }}
    />
  );
}
