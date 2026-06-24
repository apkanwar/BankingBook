import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/lib/auth';

export default function Login() {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSignIn() {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="flex-1 items-center justify-center gap-3 px-8">
        <Image
          source={require('../../assets/images/logo.png')}
          style={{ width: 240, height: 80 }}
          resizeMode="contain"
        />
        <Text className="mb-8 text-center text-base text-gray-500">
          Zero-based budgeting that makes every dollar count.
        </Text>

        <Pressable
          onPress={onSignIn}
          disabled={busy}
          className="w-full flex-row items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 active:opacity-80"
        >
          {busy ? (
            <ActivityIndicator color="#1f2933" />
          ) : (
            <>
              <Ionicons name="logo-google" size={18} color="#1f2933" />
              <Text className="text-base font-semibold text-brand-dark">
                Continue with Google
              </Text>
            </>
          )}
        </Pressable>

        {error ? (
          <Text className="mt-3 text-center text-sm text-red-500">{error}</Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
