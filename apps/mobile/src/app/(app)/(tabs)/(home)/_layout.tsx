import { Stack } from 'expo-router';

import { useLayout } from '@/lib/layout';
import { rootHeader } from '@/lib/native-header';
import { useStore } from '@/lib/store';
import { useInvestments } from '@/lib/investments';

// Home's own one-screen stack, so it can have a native header whose buttons
// land in iOS 27.1's vertical bar: folded, profile / notifications / "+" (see
// AppHeader). Open, the sidebar and SidebarAddButton cover them.
export default function HomeLayout() {
  const { chrome } = useLayout();
  const store = useStore();
  const alerts = useInvestments().alerts.length;
  return (
    <Stack
      screenOptions={
        chrome === 'strip' ? rootHeader(store.user?.avatar, store.unreadCount + alerts) : { headerShown: false }
      }
    />
  );
}
