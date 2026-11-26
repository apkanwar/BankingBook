import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import { colors } from '@bankingbook/ui';

import { useAuth } from '@/lib/auth';

const PRIVACY_POLICY_URL = 'https://www.bankingbook.app/privacy-policy';
const TERMS_URL = 'https://www.bankingbook.app/terms';

export default function Login() {
  const { signInWithGoogle, signInWithApple } = useAuth();
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: 'google' | 'apple', fn: () => Promise<void>) {
    setError(null);
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      // Apple's native sheet throws ERR_REQUEST_CANCELED when the user dismisses
      // it — that's not an error worth surfacing.
      if (e && typeof e === 'object' && 'code' in e && e.code === 'ERR_REQUEST_CANCELED') {
        return;
      }
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(null);
    }
  }

  function openPrivacyPolicy() {
    void WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL);
  }

  function openTerms() {
    void WebBrowser.openBrowserAsync(TERMS_URL);
  }

  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="flex-1 px-8 pb-4">
        <View className="flex-1 items-center justify-center gap-3">
          <Image
            source={require('../../assets/images/logo.png')}
            style={{ width: 240, height: 80 }}
            resizeMode="contain"
          />
          <Text className="mb-8 text-center text-base text-gray-500">
            Zero-based budgeting that makes every dollar count.
          </Text>

          {/* Google's 4-color gradient as a 2px border (react-native-svg draws the
              ring; the white button sits on top), matching the web login. */}
          <View className="w-full" style={{ padding: 2 }}>
            <Svg style={StyleSheet.absoluteFill}>
              <Defs>
                <SvgLinearGradient id="googleGrad" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#4285F4" />
                  <Stop offset="0.33" stopColor="#34A853" />
                  <Stop offset="0.66" stopColor="#FBBC05" />
                  <Stop offset="1" stopColor="#EA4335" />
                </SvgLinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" rx="12" ry="12" fill="url(#googleGrad)" />
            </Svg>
            <Pressable
              onPress={() => run('google', signInWithGoogle)}
              disabled={busy !== null}
              className="w-full flex-row items-center justify-center gap-2 rounded-[10px] bg-white px-5 py-3.5 active:bg-gray-50"
            >
              {busy !== null ? (
                <ActivityIndicator color={colors.gray[700]} />
              ) : (
                <>
                  <Image
                    source={require('../../assets/google_logo.png')}
                    style={{ width: 18, height: 18 }}
                  />
                  <Text className="text-base font-semibold text-gray-700">
                    Continue with Google
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          {Platform.OS === 'ios' ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={12}
              style={{ width: '100%', height: 50 }}
              onPress={() => run('apple', signInWithApple)}
            />
          ) : (
            <Pressable
              onPress={() => run('apple', signInWithApple)}
              disabled={busy !== null}
              className="w-full flex-row items-center justify-center gap-2 rounded-xl bg-black px-5 py-4 active:opacity-80"
            >
              <Ionicons name="logo-apple" size={18} color={colors.white} />
              <Text className="text-base font-semibold text-white">Continue with Apple</Text>
            </Pressable>
          )}

          {error ? (
            <Text className="mt-3 text-center text-sm text-red-500">{error}</Text>
          ) : null}
        </View>

        <Text className="text-center text-xs leading-5 text-gray-500">
          By signing in, you agree to our{' '}
          <Text
            accessibilityRole="link"
            className="font-medium text-gray-700 underline"
            onPress={openTerms}
          >
            Terms of Service
          </Text>{' '}
          and{' '}
          <Text
            accessibilityRole="link"
            className="font-medium text-gray-700 underline"
            onPress={openPrivacyPolicy}
          >
            Privacy Policy
          </Text>
          .
        </Text>
      </View>
    </SafeAreaView>
  );
}
