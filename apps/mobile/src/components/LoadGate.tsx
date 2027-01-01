import { useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

import { Button } from '@/components/ui';
import { useInvestments } from '@/lib/investments';
import { useStore } from '@/lib/store';

/** The app, or a retry when the book couldn't be read (the web twin is
 *  apps/web/src/components/LoadGate.tsx). A failed pull-to-refresh isn't one:
 *  the book already on screen stays. */
export function LoadGate({ children }: { children: ReactNode }) {
  const { loading, loadFailed, refresh } = useStore();
  const inv = useInvestments();
  const [retrying, setRetrying] = useState(false);
  const blocked = loading && loadFailed;
  useEffect(() => {
    if (blocked) SplashScreen.hideAsync();
  }, [blocked]);
  if (!blocked) return <>{children}</>;
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-gray-50 px-8">
      <Text className="text-xl font-semibold text-gray-900">Your Book Couldn&apos;t Load</Text>
      <Text className="text-center text-sm text-gray-500">
        Your data is safe. Check your connection, then try again.
      </Text>
      <Button
        title={retrying ? 'Trying…' : 'Try Again'}
        disabled={retrying}
        onPress={async () => {
          setRetrying(true);
          await Promise.all([refresh(), inv.refresh()]);
          setRetrying(false);
        }}
      />
    </View>
  );
}
