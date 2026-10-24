import {
  Children,
  createContext,
  isValidElement,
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { GlassIconButton } from './glass';
import {
  DUO_BOTTOM_GAP,
  pick,
  SIDEBAR_TITLE_TOP,
  SUPPORTED_ORIENTATIONS,
  useLayout,
  type Responsive,
} from '@/lib/layout';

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
  const { chrome, inStrip, insets, nativeBack } = useLayout({ modal });
  // Where the vertical bar exists the status bar is in it, not along the top,
  // so there's no top inset to clear. A native header (its buttons in the bar)
  // would still report one, to this view and through useSafeAreaInsets, so the
  // top edge is skipped and every screen sits at the same height.
  const noTopInset = nativeBack && !modal;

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

  // Under a native header iOS starts the scroll view pre-scrolled to clear
  // the bar (before contentInsetAdjustmentBehavior="never" applies), which
  // leaves the page 24pt low in vertical-bar mode; settle it back at the top.
  useEffect(() => {
    if (!noTopInset) return;
    const frame = requestAnimationFrame(() =>
      scrollRef.current?.scrollTo({ y: 0, animated: false }),
    );
    return () => cancelAnimationFrame(frame);
  }, [noTopInset]);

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
    // Left/right edges keep content clear of landscape insets and of iOS 27.1's
    // vertical bar (iPhone Duo), which reserves the trailing edge. Folded, a
    // native header (back / profile button in the vertical bar) would add its
    // own top inset to this view, so the top comes from the window instead and
    // every folded screen sits at the same height.
    <SafeAreaView
      edges={noTopInset ? ['left', 'right'] : ['top', 'left', 'right']}
      className="flex-1 bg-gray-50"
    >
      <FocusScrollContext.Provider value={registerFocus}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          // Insets are handled by the SafeAreaView above; under a native
          // header iOS would otherwise add the bar's height on top.
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustKeyboardInsets
          onScroll={(e) => {
            offsetY.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom: kbPad }}
          refreshControl={refreshControl}
        >
          <View
            className={`gap-4 p-4 ${modal ? 'pt-8' : ''}`}
            style={{
              // Clear the bottom tab bar; with the Duo's "+" in the vertical
              // bar instead, end level with it.
              paddingBottom: inStrip && !modal ? insets.bottom + DUO_BOTTOM_GAP : 128,
              // Open landscape: titles line up with the sidebar logo and clock.
              ...(chrome === 'sidebar' && !modal ? { paddingTop: SIDEBAR_TITLE_TOP } : null),
              // A modal with a native header (its ✕ in the vertical bar) loses
              // the bar's safe-area inset, so clear the bar from the window's.
              // (Folded only: in open landscape the sheet is a centered card
              // that never reaches the bar.)
              ...(modal && chrome === 'strip' ? { paddingRight: insets.right + 16 } : null),
            }}
          >
            {children}
          </View>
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
      {/* Shrinks rather than wrapping when four cards share a row. */}
      <Text
        className={`mt-1 text-xl font-semibold ${toneColor}`}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {value}
      </Text>
      {sub ? <Text className="mt-0.5 text-xs text-gray-400">{sub}</Text> : null}
    </View>
  );
}

/** Children laid out `columns` per row for the current layout tier. Rows are
 *  explicit (not `flex-wrap`) so a column count is exact, and the last row is
 *  padded so its cells keep the same width as the rows above. */
export function Grid({ columns, children }: { columns: Responsive<number>; children: ReactNode }) {
  const { tier } = useLayout();
  const n = pick(tier, columns);
  const items = Children.toArray(children).filter(isValidElement);
  if (n <= 1) return <>{items}</>;
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += n) rows.push(items.slice(i, i + n));
  return (
    <View className="gap-4">
      {rows.map((row, r) => (
        <View key={r} className="flex-row gap-4">
          {row.map((item, c) => (
            // Row direction so a child's `flex-1` (StatCard) fills the cell's
            // width; in a column cell it would grow from a 0 height instead.
            <View key={c} className="min-w-0 flex-1 flex-row">
              {item}
            </View>
          ))}
          {Array.from({ length: n - row.length }, (_, k) => (
            <View key={`pad-${k}`} className="flex-1" />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Two groups of cards: stacked in order on compact screens, side by side on
 *  wide ones. Pair only cards that are already adjacent so the compact order
 *  never changes. A column with nothing in it gives the other the full width. */
export function Columns({ children }: { children: [ReactNode, ReactNode] }) {
  const { wide } = useLayout();
  const [left, right] = children;
  if (!wide) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }
  return (
    <View className="flex-row items-start gap-4">
      {left}
      {right}
    </View>
  );
}

/** One side of `Columns`; renders nothing when all its children are null. */
export function Column({ children }: { children: ReactNode }) {
  const { wide } = useLayout();
  const items = Children.toArray(children).filter(isValidElement);
  if (items.length === 0) return null;
  // On compact screens the cards fall straight into Screen's `gap-4` column.
  if (!wide) return <>{items}</>;
  return <View className="min-w-0 flex-1 gap-4">{items}</View>;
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
  const insets = useSafeAreaInsets();
  const { chrome } = useLayout();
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
    <RNModal
      visible={visible}
      transparent
      animationType="none"
      supportedOrientations={SUPPORTED_ORIENTATIONS}
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/40" style={{ paddingBottom: keyboardHeight }}>
        <Pressable className="absolute inset-0" onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View style={{ transform: [{ translateY }] }}>
            <Pressable
              // Full width; the content gets even side padding wide enough to
              // clear iOS 27.1's vertical bar, so it stays centered. Folded,
              // that would leave the content cramped on the narrow cover
              // screen, and the bar has nothing at the sheet's height (its tab
              // bar is under the sheet), so the content spans the full width.
              style={{
                maxHeight: sheetMaxHeight,
                paddingHorizontal:
                  chrome === 'strip' ? 24 : 32 + Math.max(insets.left, insets.right),
              }}
              className="rounded-t-3xl bg-white pb-14 pt-4"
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
  hideBackWithSidebar,
  hideBack,
}: {
  title: string;
  /** Small pill beside the title, e.g. "Beta". */
  badge?: string;
  onBack: () => void;
  right?: ReactNode;
  /** For Details sections: drop the glass back button while the Duo's sidebar
   *  shows (it reaches every section directly) and when folded (a native back
   *  button in the vertical bar replaces it; see budget/_layout.tsx). */
  hideBackWithSidebar?: boolean;
  /** Drop it outright, e.g. when a native back button replaces it. */
  hideBack?: boolean;
}) {
  const { sidebar, chrome } = useLayout();
  const showBack = !hideBack && !(hideBackWithSidebar && (sidebar || chrome === 'strip'));
  // Back on the left, controls on the right, title centered as an overlay that
  // ignores touches so it never shifts as the right controls grow.
  return (
    <View className="h-10 flex-row items-center justify-between">
      {showBack ? <GlassIconButton icon="chevron-back" onPress={onBack} /> : <View className="w-10" />}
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
