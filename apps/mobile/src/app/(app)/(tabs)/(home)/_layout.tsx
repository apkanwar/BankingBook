import { Stack } from 'expo-router';

import { useLayout } from '@/lib/layout';
import { BACK_HEADER, landscapeHeader, rootHeader } from '@/lib/native-header';
import { useStore } from '@/lib/store';
import { useNotificationBadge } from '@/lib/sharing';

// Home's own stack, so it can have a native header whose buttons land in iOS
// 27.1's vertical bar: folded, profile / notifications / "+" (see AppHeader).
// Open, the sidebar and SidebarAddButton cover them. In a shared book Home
// lists its plans, which open here too (plans/[id]), with a back button.
export default function HomeLayout() {
  const { chrome, nativeBack } = useLayout();
  const store = useStore();
  const badge = useNotificationBadge();
  return (
    <Stack
      screenOptions={({ route }) => {
        if (route.name === 'index') {
          return chrome === 'strip' ? rootHeader(store.user?.avatar, badge) : { headerShown: false };
        }
        if (!nativeBack) return { headerShown: false };
        if (chrome !== 'strip') return landscapeHeader(true);
        return { ...BACK_HEADER, headerShown: true };
      }}
    />
  );
}
