import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useQuickActionRouting } from 'expo-quick-actions/router';
import * as SplashScreen from 'expo-splash-screen';

import { ToastProvider } from '@/components/Toast';
import { QuickActionShortcuts } from '@/lib/quick-action-shortcuts';
import { NotificationSettingsProvider, ReminderScheduler } from '@/lib/reminders';
import { SiriExpenseDrain, SiriSummaryMirror } from '@/lib/siri-expenses';
import { BudgetProvider, useStore } from '@/lib/store';

/** Keep the native splash up until the budget store has hydrated. */
function SplashHider() {
  const { loading } = useStore();
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);
  return null;
}

export default function AppLayout() {
  // Navigate to a quick action's `params.href` (must be inside the auth-gated
  // layout, not the root one, so the push lands after the session check).
  useQuickActionRouting();

  return (
    <BudgetProvider>
      <NotificationSettingsProvider>
        <ToastProvider>
          <SplashHider />
          <SiriExpenseDrain />
          <SiriSummaryMirror />
          <ReminderScheduler />
          <QuickActionShortcuts />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="add-menu"
              options={{ presentation: 'transparentModal', animation: 'fade' }}
            />
            <Stack.Screen
              name="quick-action"
              options={{ presentation: 'transparentModal', animation: 'fade' }}
            />
            <Stack.Screen name="profile" options={{ presentation: 'modal' }} />
            <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
          </Stack>
        </ToastProvider>
      </NotificationSettingsProvider>
    </BudgetProvider>
  );
}
