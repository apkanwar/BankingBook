import { useRef, useState } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { SUPPORTED_ORIENTATIONS } from '@/lib/layout';

const BUBBLE_WIDTH = 280;
/** Closest the bubble gets to the screen's edges. */
const MARGIN = 16;
/** Gap between the icon and the bubble. */
const GAP = 8;
/** Room the bubble needs below the icon; with less, it opens above. */
const MIN_BELOW = 200;

type Anchor = { x: number; y: number; width: number; height: number };

/** An ⓘ button that explains a figure (the web twin is
 *  apps/web/src/components/InfoTip.tsx). The bubble is in a Modal so nothing
 *  on the screen covers or clips it; a tap anywhere closes it. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const icon = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const win = useWindowDimensions();
  const close = () => setAnchor(null);

  const width = Math.min(BUBBLE_WIDTH, win.width - MARGIN * 2);
  // Right edges line up, unless that would run off the screen.
  const left = anchor
    ? Math.max(MARGIN, Math.min(anchor.x + anchor.width - width, win.width - MARGIN - width))
    : 0;
  const below = anchor ? win.height - (anchor.y + anchor.height) >= MIN_BELOW : true;

  return (
    <>
      <Pressable
        ref={icon}
        onPress={() =>
          icon.current?.measureInWindow((x, y, w, height) => setAnchor({ x, y, width: w, height }))
        }
        hitSlop={14}
        accessibilityRole="button"
        accessibilityLabel={`About ${label}`}
        className="active:opacity-60"
      >
        <Ionicons name="information-circle-outline" size={18} color={colors.gray[400]} />
      </Pressable>
      <Modal
        visible={anchor !== null}
        transparent
        animationType="fade"
        supportedOrientations={SUPPORTED_ORIENTATIONS}
        onRequestClose={close}
      >
        <Pressable
          className="flex-1"
          onPress={close}
          accessibilityLabel={text}
          accessibilityHint="Closes this tip"
        >
          {anchor ? (
            <View
              className="absolute rounded-xl bg-gray-900 px-3 py-2.5"
              style={{
                width,
                left,
                ...(below
                  ? { top: anchor.y + anchor.height + GAP }
                  : { bottom: win.height - anchor.y + GAP }),
              }}
            >
              <Text className="text-sm text-white">{text}</Text>
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}
