import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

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
  return (
    <BudgetProvider>
      <SplashHider />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="add-menu"
          options={{ presentation: 'transparentModal', animation: 'fade' }}
        />
        <Stack.Screen name="profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
      </Stack>
    </BudgetProvider>
  );
}
