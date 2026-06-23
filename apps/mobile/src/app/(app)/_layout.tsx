import { Stack } from 'expo-router';

import { BudgetProvider } from '@/lib/store';

export default function AppLayout() {
  return (
    <BudgetProvider>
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
