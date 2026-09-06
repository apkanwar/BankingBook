import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  type RefreshControlProps,
  ScrollView,
  Text,
  TextInput,
  type TextInputProps,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { GlassIconButton } from './glass';

// iOS auto-scrolls focused inputs above the keyboard via the ScrollView's
// `automaticallyAdjustKeyboardInsets`; Android has no equivalent, so inputs near
// the page bottom (Merchant Rules, plan cost rows) get covered. `Input` reports
// its focus through this context and `Screen` scrolls it into view on Android.
const FocusScrollContext = createContext<((node: TextInput | null) => void) | null>(null);

/** Full-screen scrollable surface with the app's gray background. */
export function Screen({
  children,
  modal,
  refreshControl,
}: {
  children: ReactNode;
  modal?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const offsetY = useRef(0);
  const kbHeight = useRef(0);
  const focusedNode = useRef<TextInput | null>(null);
  const [kbPad, setKbPad] = useState(0);

  const scrollNodeIntoView = useCallback((node: TextInput | null) => {
    if (Platform.OS !== 'android' || !node || kbHeight.current === 0) return;
    // Let the keyboard + extra bottom padding settle before measuring.
    setTimeout(() => {
      node.measureInWindow((_x, y, _w, h) => {
        const keyboardTop = Dimensions.get('window').height - kbHeight.current;
        const margin = 24;
        const overlap = y + h - (keyboardTop - margin);
        if (overlap > 0) {
          scrollRef.current?.scrollTo({ y: offsetY.current + overlap, animated: true });
        }
      });
    }, 60);
  }, []);

  // Remember the focused input, and re-scroll when switching fields while the
  // keyboard is already up (keyboardDidShow won't fire again then).
  const registerFocus = useCallback(
    (node: TextInput | null) => {
      focusedNode.current = node;
      scrollNodeIntoView(node);
    },
    [scrollNodeIntoView],
  );

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      kbHeight.current = e.endCoordinates.height;
      setKbPad(e.endCoordinates.height);
      scrollNodeIntoView(focusedNode.current);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      kbHeight.current = 0;
      setKbPad(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [scrollNodeIntoView]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-gray-50">
      <FocusScrollContext.Provider value={registerFocus}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          onScroll={(e) => {
            offsetY.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom: kbPad }}
          refreshControl={refreshControl}
        >
          <View className={`gap-4 p-4 pb-32 ${modal ? 'pt-8' : ''}`}>{children}</View>
        </ScrollView>
      </FocusScrollContext.Provider>
    </SafeAreaView>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View className="rounded-2xl border border-gray-200 bg-white p-4">
      {title ? (
        <Text className="mb-3 text-sm font-semibold text-gray-900">{title}</Text>
      ) : null}
      {children}
    </View>
  );
}

export function StatCard({
  label,
  value,
  tone = 'default',
  sub,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'bad' | 'info';
  sub?: string;
}) {
  const toneColor =
    tone === 'good'
      ? 'text-emerald-600'
      : tone === 'bad'
        ? 'text-red-500'
        : tone === 'info'
          ? 'text-blue-600'
          : 'text-gray-900';
  return (
    <View className="flex-1 rounded-2xl border border-gray-200 bg-white p-4">
      <Text className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </Text>
      <Text className={`mt-1 text-xl font-semibold ${toneColor}`}>{value}</Text>
      {sub ? <Text className="mt-0.5 text-xs text-gray-400">{sub}</Text> : null}
    </View>
  );
}

export function EmptyText({ children }: { children: ReactNode }) {
  return <Text className="py-4 text-center text-sm text-gray-400">{children}</Text>;
}

/** Flex-based progress bar (pct is 0..1). */
export function ProgressBar({ pct, color }: { pct: number; color: string }) {
  return (
    <View className="h-2 flex-row overflow-hidden rounded-full bg-gray-100">
      <View style={{ flex: pct, backgroundColor: color }} />
      <View style={{ flex: 1 - pct }} />
    </View>
  );
}

/** Bottom-sheet modal used by all the add/edit forms. */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  scrollable = true,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Set false for short content that owns a drag gesture — a ScrollView wins
   *  vertical pans over a child PanResponder, which makes dragging impossible. */
  scrollable?: boolean;
}) {
  // Bottom sheet (iOS + Android) — RN content stays fully interactive.
  // The dim tint just appears (no slide); only the sheet slides up, so we drive
  // the slide ourselves and tell RN's Modal not to animate.
  const { height } = useWindowDimensions();
  const [translateY] = useState(() => new Animated.Value(height));
  useEffect(() => {
    if (!visible) return;
    translateY.setValue(height);
    Animated.timing(translateY, {
      toValue: 0,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, translateY, height]);

  // Inside an RN Modal, Android's window doesn't resize for the keyboard, so
  // KeyboardAvoidingView is a no-op there. Track the keyboard ourselves and lift
  // the sheet above it (iOS keeps using KeyboardAvoidingView below).
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) =>
      setKeyboardHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const sheetMaxHeight = keyboardHeight > 0 ? height - keyboardHeight - 24 : height * 0.88;

  return (
    <RNModal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40" style={{ paddingBottom: keyboardHeight }}>
        <Pressable className="absolute inset-0" onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View style={{ transform: [{ translateY }] }}>
            <Pressable
              style={{ maxHeight: sheetMaxHeight }}
              className="rounded-t-3xl bg-white px-8 pb-14 pt-4"
              onPress={() => {}}
            >
              <View className="mb-3 items-center">
                <View className="h-1.5 w-10 rounded-full bg-gray-300" />
              </View>
              <View className="mb-4 pt-8 flex-row items-center justify-center">
                <Text className="text-2xl font-semibold text-gray-900">{title}</Text>
              </View>
              {/* flexShrink lets the panel's maxHeight actually bound this, so a
                  tall form scrolls instead of overflowing on a short screen. */}
              {scrollable ? (
                <ScrollView
                  className="mb-4"
                  style={{ flexShrink: 1 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {children}
                </ScrollView>
              ) : (
                <View className="mb-4">{children}</View>
              )}
            </Pressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </RNModal>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-xs font-medium text-gray-500">{label}</Text>
      {children}
    </View>
  );
}

export function Input({
  className = '',
  onFocus,
  ...props
}: TextInputProps & { className?: string }) {
  const ref = useRef<TextInput>(null);
  // Lets the enclosing Screen scroll this input above the keyboard on Android.
  const registerFocus = useContext(FocusScrollContext);
  return (
    <TextInput
      ref={ref}
      placeholderTextColor="#9ca3af"
      textAlignVertical="center"
      className={`rounded-lg border border-gray-200 px-3 py-2.5 text-base text-gray-900 ${className}`}
      style={{ includeFontPadding: false, lineHeight: 16 }}
      onFocus={(e) => {
        registerFocus?.(ref.current);
        onFocus?.(e);
      }}
      {...props}
    />
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  className = '',
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  className?: string;
}) {
  const bg =
    variant === 'primary'
      ? 'bg-brand'
      : variant === 'danger'
        ? 'bg-red-500'
        : 'bg-white';
  const fg =
    variant === 'primary'
      ? 'text-brand-dark'
      : variant === 'danger'
        ? 'text-white'
        : 'text-blue-600';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`items-center rounded-xl px-5 py-3 active:opacity-80 ${bg} ${disabled ? 'opacity-40' : ''} ${className}`}
    >
      <Text className={`text-base font-semibold ${fg}`}>{title}</Text>
    </Pressable>
  );
}

/** Round "+" header button used to open add sheets. */
export function AddButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      className="h-9 w-9 items-center justify-center rounded-full bg-brand active:opacity-80"
    >
      <Ionicons name="add" size={22} color="#1f2933" />
    </Pressable>
  );
}

/** Small pill marking a feature, e.g. "Beta". `leading-none` + no Android font
 *  padding so the pill hugs its text instead of sitting low in its box. */
export function Badge({ label }: { label: string }) {
  return (
    <View className="rounded-full bg-blue-600 px-2 py-1">
      <Text
        className="text-xs font-semibold uppercase leading-none text-white"
        style={{ includeFontPadding: false }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Glass back button + centered title for pushed detail screens (modal-style). */
export function DetailHeader({
  title,
  badge,
  onBack,
  right,
}: {
  title: string;
  /** Small pill beside the title, e.g. "Beta". */
  badge?: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  // Back on the left, controls on the right, title centered as an overlay that
  // ignores touches so it never shifts as the right controls grow.
  return (
    <View className="h-10 flex-row items-center justify-between">
      <GlassIconButton icon="chevron-back" onPress={onBack} />
      {/* `absolute` is load-bearing: without it RN treats inset-0 as a zero
          offset on a normal flex child, so justify-between shoves the title
          left as soon as the right-hand controls grow (e.g. select mode). */}
      <View
        pointerEvents="none"
        className="absolute inset-0 items-center justify-center px-14"
      >
        <Text className="text-2xl font-bold text-gray-900" numberOfLines={1}>
          {title}
        </Text>
      </View>
      {badge || right ? (
        <View className="flex-row items-center gap-2">
          {badge ? <Badge label={badge} /> : null}
          {right}
        </View>
      ) : (
        <View className="w-10" />
      )}
    </View>
  );
}

/** Back chevron + label row for pushed detail screens. */
export function BackRow({ label = 'Back', onPress }: { label?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} className="flex-row items-center gap-1 active:opacity-60">
      <Ionicons name="chevron-back" size={20} color="#6b7280" />
      <Text className="text-sm font-medium text-gray-500">{label}</Text>
    </Pressable>
  );
}

/** Native confirm dialog → resolves true if the user confirms. */
export function confirmDelete(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert('Delete?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}
