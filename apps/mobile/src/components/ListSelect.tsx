import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { GlassIconButton, GlassSurface, DARK_TINT } from './glass';
import type { SwipeListSelection } from './NativeSwipeList';
import { barButton } from '@/lib/native-header';

/**
 * Select mode for a native list page (Income, Expenses): the Select button,
 * then Done + Select All + Delete. Returns both forms of the controls, a glass
 * pill for the page header and native bar buttons for iOS's vertical bar, plus
 * the `selection` to hand to NativeSwipeList.
 *
 * `ids` are the rows on screen (after any search), so Select All picks what's
 * visible. `onDelete` confirms and deletes; select mode ends once it's done.
 */
export function useListSelect({
  ids,
  disabled,
  onDelete,
}: {
  ids: string[];
  disabled: boolean;
  onDelete: (ids: string[]) => Promise<boolean>;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  // Rows that left the screen (search, a new month) drop out of the selection.
  const picked = selected.filter((id) => ids.includes(id));
  const allSelected = ids.length > 0 && ids.every((id) => picked.includes(id));

  const exit = () => {
    setSelecting(false);
    setSelected([]);
  };
  const toggleAll = () => setSelected(allSelected ? [] : ids);
  const remove = async () => {
    if (picked.length > 0 && (await onDelete(picked))) exit();
  };

  const barItems = disabled
    ? []
    : !selecting
      ? [barButton('Select', 'checkmark.circle', () => setSelecting(true))]
      : [
          barButton('Done', 'xmark', exit),
          barButton(
            allSelected ? 'Deselect All' : 'Select All',
            allSelected ? 'checkmark.circle.fill' : 'checklist',
            toggleAll,
          ),
          barButton('Delete', 'trash', remove, { disabled: picked.length === 0 }),
        ];

  const controls = disabled ? null : !selecting ? (
    <GlassIconButton icon="checkmark-circle-outline" onPress={() => setSelecting(true)} />
  ) : (
    // X + select-all + trash, connected in one glass pill.
    <GlassSurface
      colorScheme="dark"
      tintColor={DARK_TINT}
      style={{ height: 40, borderRadius: 999, justifyContent: 'center' }}
    >
      <View className="h-10 flex-row items-center px-2 gap-2">
        <Pressable
          onPress={exit}
          hitSlop={4}
          accessibilityLabel="Done"
          className="h-10 w-9 items-center justify-center active:opacity-60"
        >
          <Ionicons name="close" size={20} color={colors.white} />
        </Pressable>
        <Pressable
          onPress={toggleAll}
          hitSlop={4}
          accessibilityLabel={allSelected ? 'Deselect All' : 'Select All'}
          className="h-10 w-9 items-center justify-center active:opacity-60"
        >
          <Ionicons
            name={allSelected ? 'checkmark-done' : 'checkmark-done-outline'}
            size={20}
            color={colors.white}
          />
        </Pressable>
        <Pressable
          onPress={remove}
          disabled={picked.length === 0}
          hitSlop={4}
          accessibilityLabel="Delete"
          className="h-10 w-9 items-center justify-center active:opacity-60"
        >
          <Ionicons
            name="trash-outline"
            size={19}
            color={picked.length ? colors.white : 'rgba(255,255,255,0.45)'}
          />
        </Pressable>
      </View>
    </GlassSurface>
  );

  const selection: SwipeListSelection | undefined = disabled
    ? undefined
    : {
        selecting,
        selected: picked,
        onChange: setSelected,
        // Android: long-press starts selecting with that row picked (Gmail).
        onLongPress: (id) => {
          setSelecting(true);
          setSelected([id]);
        },
      };

  return { selecting, barItems, controls, selection };
}
