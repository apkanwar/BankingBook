import { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import { useQuickActionRouting } from 'expo-quick-actions/router';
import * as SplashScreen from 'expo-splash-screen';

import { ToastProvider } from '@/components/Toast';
import { QuickActionShortcuts } from '@/lib/quick-action-shortcuts';
import { NotificationSettingsProvider, ReminderScheduler } from '@/lib/reminders';
import { SavingsAdviceToast } from '@/lib/savings-advice-toast';
import { SiriExpenseDrain, SiriLookupMirror, SiriSummaryMirror } from '@/lib/siri-expenses';
import { useLayout } from '@/lib/layout';
import { NATIVE_CLOSE_HEADER } from '@/lib/native-header';
import { BudgetProvider, useStore } from '@/lib/store';
import { InvestmentsProvider } from '@/lib/investments';
import { refreshVerticalBar } from '../../../modules/vertical-bar';

/** Keep the native splash up until the budget store has hydrated. */
function SplashHider() {
  const { loading } = useStore();
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);
  return null;
}

/** iOS 27.1 vertical bar (iPhone Duo): after each navigation, have UIKit
 *  re-resolve which tab bar / back button belongs in it. */
function VerticalBarSync() {
  const pathname = usePathname();
  useEffect(() => {
    refreshVerticalBar();
  }, [pathname]);
  return null;
}

export default function AppLayout() {
  // Navigate to a quick action's `params.href` (must be inside the auth-gated
  // layout, not the root one, so the push lands after the session check).
  useQuickActionRouting();
  // Where iOS 27.1's vertical bar exists (iPhone Duo folded / open landscape),
  // modals close with a native ✕ that iOS places in it, like Settings.
  const { nativeBack } = useLayout();
  const modalHeader = nativeBack ? { headerShown: true, ...NATIVE_CLOSE_HEADER } : null;

  return (
    <BudgetProvider>
      <InvestmentsProvider>
        <NotificationSettingsProvider>
          <ToastProvider>
            <SplashHider />
            <SiriExpenseDrain />
            <SiriSummaryMirror />
            <SiriLookupMirror />
            <ReminderScheduler />
            <SavingsAdviceToast />
            <QuickActionShortcuts />
            <VerticalBarSync />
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
              <Stack.Screen name="profile" options={{ presentation: 'modal', ...modalHeader }} />
              <Stack.Screen
                name="notifications"
                options={{ presentation: 'modal', ...modalHeader }}
              />
            </Stack>
          </ToastProvider>
        </NotificationSettingsProvider>
      </InvestmentsProvider>
    </BudgetProvider>
  );
}
