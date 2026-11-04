/**
 * App-wide toast with an optional Undo. Used by every path that fires a quick
 * action — the dashboard card and the home-screen shortcut route — so a tap
 * gives the same feedback wherever it came from.
 *
 * Deliberately not a Modal: an RN Modal would steal focus and can't sit under
 * the floating tab bar. This renders as an absolutely-positioned sibling of the
 * navigator, so it floats over whatever screen is showing.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/lib/layout';

/** How long a toast stays up before fading out. */
const TOAST_MS = 6000;

export interface ToastAction {
  label: string;
  onPress: () => void;
  /** Brand-coloured; the rest render muted. */
  primary?: boolean;
}

export interface ToastOptions {
  message: string;
  /** Optional bold first line. */
  title?: string;
  /** When given, the toast shows an "Undo" button that runs this and dismisses. */
  undo?: () => void;
  /** Extra buttons; each runs its handler and then dismisses the toast. */
  actions?: ToastAction[];
  /** Stay up until an action is pressed instead of fading after TOAST_MS. */
  sticky?: boolean;
}

interface ToastApi {
  showToast: (options: ToastOptions) => void;
}

const Ctx = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast must be used inside a ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { inStrip, addButton, besideAdd, sidebarWidth } = useLayout();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    Animated.timing(opacity, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => setToast(null));
  }, [clearTimer, opacity]);

  const showToast = useCallback(
    (options: ToastOptions) => {
      clearTimer();
      setToast(options);
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      if (!options.sticky) timer.current = setTimeout(dismiss, TOAST_MS);
    },
    [clearTimer, dismiss, opacity],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const api = useMemo(() => ({ showToast }), [showToast]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            // Side insets keep it clear of landscape notches and iOS 27.1's
            // vertical bar (iPhone Duo).
            left: insets.left + sidebarWidth + 16,
            right: inStrip ? besideAdd : insets.right + 16,
            // Clears the floating tab bar, same anchor the add menu uses; on
            // the Duo it sits level with, and beside, its + on the side.
            bottom: inStrip ? addButton.bottom : insets.bottom + 72,
            opacity,
          }}
        >
          <View className="flex-row items-center gap-3 rounded-2xl bg-gray-900 px-4 py-4">
            <View className="flex-1">
              {toast.title ? (
                <Text className="text-sm font-semibold text-white" numberOfLines={1}>
                  {toast.title}
                </Text>
              ) : null}
              <Text className="text-sm text-white" numberOfLines={toast.title ? 3 : 2}>
                {toast.message}
              </Text>
            </View>
            {toast.undo ? (
              <Pressable
                onPress={() => {
                  toast.undo?.();
                  dismiss();
                }}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text className="text-sm font-semibold text-brand-300">Undo</Text>
              </Pressable>
            ) : null}
            {(toast.actions ?? []).map((a) => (
              <Pressable
                key={a.label}
                onPress={() => {
                  a.onPress();
                  dismiss();
                }}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text
                  className={`text-sm font-semibold ${a.primary ? 'text-brand-300' : 'text-gray-400'}`}
                >
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}
