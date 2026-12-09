import '@/global.css';

import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthProvider, useAuth } from '@/lib/auth';

// Hold the native splash until we know what to render, so there's no flash of a
// "Loading…" screen. Signed-out reveals login here; signed-in waits for the
// budget store to hydrate (see (app)/_layout).
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Home-screen quick actions are published from QuickActionShortcuts in
  // (app)/_layout — they mirror the user's own quick actions, so they need the
  // budget store, which doesn't exist this far up the tree.
  // Gesture root: swipe actions on list rows (SwipeRow) need it.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
          <StatusBar style="dark" />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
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
