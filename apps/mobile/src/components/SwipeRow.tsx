import { useRef, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

type IconName = keyof typeof Ionicons.glyphMap;

export interface SwipeAction {
  label: string;
  icon: IconName;
  /** Background, e.g. colors.red[500]. */
  color: string;
  onPress: () => void;
}

const ACTION_WIDTH = 80;

function Actions({ actions, close }: { actions: SwipeAction[]; close: () => void }) {
  return (
    <View className="flex-row">
      {actions.map((a) => (
        <Pressable
          key={a.label}
          accessibilityRole="button"
          accessibilityLabel={a.label}
          onPress={() => {
            close();
            a.onPress();
          }}
          style={{ width: ACTION_WIDTH, backgroundColor: a.color }}
          className="items-center justify-center gap-1 active:opacity-80"
        >
          <Ionicons name={a.icon} size={20} color={colors.white} />
          <Text className="text-xs font-semibold text-white">{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * A list row with swipe actions, like Mail and Messages: swipe right to reveal
 * `leading` actions, left for `trailing` ones, then tap one. The actions are
 * also offered to screen readers on the row itself.
 */
export function SwipeRow({
  leading = [],
  trailing = [],
  children,
}: {
  leading?: SwipeAction[];
  trailing?: SwipeAction[];
  children: ReactNode;
}) {
  const ref = useRef<SwipeableMethods>(null);
  const close = () => ref.current?.close();
  const all = [...leading, ...trailing];
  return (
    <Swipeable
      ref={ref}
      friction={2}
      overshootLeft={false}
      overshootRight={false}
      leftThreshold={ACTION_WIDTH / 2}
      rightThreshold={ACTION_WIDTH / 2}
      renderLeftActions={leading.length ? () => <Actions actions={leading} close={close} /> : undefined}
      renderRightActions={trailing.length ? () => <Actions actions={trailing} close={close} /> : undefined}
    >
      <View
        className="bg-white"
        accessibilityActions={all.map((a) => ({ name: a.label, label: a.label }))}
        onAccessibilityAction={(e) => all.find((a) => a.label === e.nativeEvent.actionName)?.onPress()}
      >
        {children}
      </View>
    </Swipeable>
  );
}
