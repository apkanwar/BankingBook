import '@/global.css';

import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as QuickActions from 'expo-quick-actions';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/lib/auth';

// Hold the native splash until we know what to render, so there's no flash of a
// "Loading…" screen. Signed-out reveals login here; signed-in waits for the
// budget store to hydrate (see (app)/_layout).
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Home-screen quick actions (long-press the app icon). Routing for
  // `params.href` happens in (app)/_layout via useQuickActionRouting, which
  // must live below the auth gate. SF Symbols are iOS-only.
  useEffect(() => {
    QuickActions.setItems([
      {
        id: 'add-expense',
        title: 'Add Expense',
        icon: Platform.OS === 'ios' ? 'symbol:receipt' : 'shortcut_expense',
        params: { href: '/add-menu?kind=expense' },
      },
      {
        id: 'add-income',
        title: 'Add Income',
        icon: Platform.OS === 'ios' ? 'symbol:banknote' : 'shortcut_income',
        params: { href: '/add-menu?kind=income' },
      },
      {
        id: 'add-plan',
        title: 'Create Payment Plan',
        icon: Platform.OS === 'ios' ? 'symbol:flag' : 'shortcut_plan',
        params: { href: '/add-menu?kind=plan' },
      },
    ]);
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
        <StatusBar style="dark" />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inApp = (segments as string[])[0] === '(app)';
    if (!session && inApp) {
      router.replace('/login');
    } else if (session && !inApp) {
      router.replace('/');
    }
    // Signed-out: login has no async data, so drop the splash now. Signed-in:
    // the (app) layout hides it once the store finishes loading.
    if (!session) SplashScreen.hideAsync();
  }, [session, loading, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(app)" />
      <Stack.Screen name="login" />
    </Stack>
  );
}
