import { Stack } from 'expo-router';

import { useLayout } from '@/lib/layout';
import { rootHeader } from '@/lib/native-header';
import { useStore } from '@/lib/store';
import { useNotificationBadge } from '@/lib/sharing';

// A shared book's third tab: one screen, with Home's folded native header.
export default function ThirdLayout() {
  const { chrome } = useLayout();
  const store = useStore();
  const badge = useNotificationBadge();
  return (
    <Stack
      screenOptions={
        chrome === 'strip' ? rootHeader(store.user?.avatar, badge) : { headerShown: false }
      }
    />
  );
}
