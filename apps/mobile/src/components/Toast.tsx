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
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { useLayout } from '@/lib/layout';

/** How long a toast stays up before fading out. */
const TOAST_MS = 5000;

export interface ToastOptions {
  /** Body text; optional when a title says it all. */
  message?: string;
  /** Optional bold first line. */
  title?: string;
  /** When given, the toast shows an "Undo" button that runs this and dismisses. */
  undo?: () => void;
  /** A labelled text button (like Undo) that runs this, then dismisses. */
  action?: { label: string; onPress: () => void };
  /** Shows an ✕ that runs this, then dismisses. */
  onClose?: () => void;
  /** Stays up until one of its buttons is used (give it `onClose`). */
  sticky?: boolean;
  /** Runs once it's gone, whether closed, timed out or replaced by another. */
  onHide?: () => void;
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
  const onHide = useRef<(() => void) | undefined>(undefined);
  const [opacity] = useState(() => new Animated.Value(0));

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  /** The toast that's up is going: tell it, and remember the next one's. */
  const hidden = useCallback((next?: () => void) => {
    const last = onHide.current;
    onHide.current = next;
    last?.();
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    hidden();
    Animated.timing(opacity, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
      // Cut short means another toast is already up.
    }).start(({ finished }) => {
      if (finished) setToast(null);
    });
  }, [clearTimer, hidden, opacity]);

  const showToast = useCallback(
    (options: ToastOptions) => {
      clearTimer();
      hidden(options.onHide);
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
    [clearTimer, dismiss, hidden, opacity],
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
              {toast.message ? (
                <Text className="text-sm text-white" numberOfLines={toast.title ? 3 : 2}>
                  {toast.message}
                </Text>
              ) : null}
              {/* An action sits under the title, unlike Undo beside it. */}
              {toast.action ? (
                <Pressable
                  onPress={() => {
                    toast.action?.onPress();
                    dismiss();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  className="mt-1 self-start"
                >
                  <Text className="text-sm font-semibold text-brand-300">{toast.action.label}</Text>
                </Pressable>
              ) : null}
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
            {toast.onClose ? (
              <Pressable
                onPress={() => {
                  toast.onClose?.();
                  dismiss();
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Dismiss"
                className="-mr-1 rounded-full p-1 active:bg-gray-800"
              >
                <Ionicons name="close" size={18} color={colors.gray[400]} />
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}
