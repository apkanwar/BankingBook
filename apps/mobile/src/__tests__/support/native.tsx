import { Fragment, useEffect, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

// Stand-ins for what iOS and Android draw themselves. Their props are what's
// under test; the drawing can only be checked on a device.

export const Ionicons = ({ name }: { name: string }) => <Text>{`icon:${name}`}</Text>;
Ionicons.glyphMap = {};

const Box = ({ children, label }: { children?: ReactNode; label?: ReactNode }) => (
  <View>
    {typeof label === 'string' ? <Text>{label}</Text> : label}
    {children}
  </View>
);
const SwiftButton = ({ label, onPress, children }: { label?: string; onPress?: () => void; children?: ReactNode }) => (
  <Pressable onPress={onPress} accessibilityLabel={label}>
    {children ?? <Text>{label}</Text>}
  </Pressable>
);
/** Any component of a native UI library: its label and children. */
const library = (known: Record<string, unknown>) =>
  new Proxy(known, { get: (t, k: string) => (k === '__esModule' ? false : (t[k] ?? Box)) });
export const swiftUI = library({ Button: SwiftButton });
export const compose = library({});
export const modifiers = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? false : () => ({})) });

interface Action {
  label: string;
  onPress: () => void;
}
interface Row {
  id: string;
  title: string;
  lines?: string[];
  badge?: { label: string };
  onPress?: () => void;
  leading?: Action;
  trailing?: Action;
  button?: Action;
}

/** A swipe list row: its text, a press, and each swipe as a button. */
export function NativeSwipeList({
  rows,
  extras = [],
  selection,
}: {
  rows: Row[];
  extras?: { key: string; node: ReactNode }[];
  selection?: { selecting: boolean; selected: string[]; onChange: (ids: string[]) => void };
}) {
  const press = (r: Row) => {
    if (!selection?.selecting) return r.onPress?.();
    const { selected, onChange } = selection;
    onChange(selected.includes(r.id) ? selected.filter((x) => x !== r.id) : [...selected, r.id]);
  };
  return (
    <View>
      {extras.map((e) => (
        <Fragment key={e.key}>{e.node}</Fragment>
      ))}
      {rows.map((r) => (
        <View key={r.id} testID="row">
          <Pressable accessibilityLabel={`row ${r.title}`} onPress={() => press(r)}>
            <Text>{[r.title, ...(r.lines ?? []), r.badge?.label].filter(Boolean).join(' | ')}</Text>
          </Pressable>
          {[r.leading, r.trailing, r.button].map((a, i) =>
            a ? (
              <Pressable key={i} accessibilityLabel={`${a.label} ${r.title}`} onPress={a.onPress}>
                <Text>{a.label}</Text>
              </Pressable>
            ) : null,
          )}
        </View>
      ))}
    </View>
  );
}

/** A test sets a date with its onChange (see pickDate). */
export const DatePicker = (props: object) => <View testID="date-picker" {...props} />;

export const router = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  dismiss: jest.fn(),
  dismissAll: jest.fn(),
  canGoBack: () => true,
  canDismiss: () => false,
};
const Passthrough = ({ children }: { children?: ReactNode }) => <>{children}</>;
export const params = { current: {} as Record<string, string> };
export const expoRouter = {
  router,
  useRouter: () => router,
  usePathname: () => '/',
  useSegments: () => [],
  useLocalSearchParams: () => params.current,
  useNavigation: () => ({ getState: () => undefined, reset: jest.fn(), setOptions: jest.fn() }),
  useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  Stack: Object.assign(Passthrough, { Screen: () => null }),
  Link: Passthrough,
  Redirect: () => null,
};
