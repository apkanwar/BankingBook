import { Children, createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

/** Matches Screen's p-4: the pager bleeds into it so each page keeps the same
 *  side gutter while swiping. */
const GUTTER = 16;

/** Narrower than this, a tab shows its icon (when given) instead of its label,
 *  which would otherwise shrink to fit. */
const MIN_LABEL_TAB = 96;

/** Lets a page's own horizontal gestures (native swipe lists) hold the pages
 *  still: `hold(true)` when a touch lands on one, `hold(false)` when it ends.
 *  Outside SwipeTabs it does nothing. */
const PagerHold = createContext<(on: boolean) => void>(() => {});
export const usePagerHold = () => useContext(PagerHold);

/**
 * Pill tabs over horizontally swipeable pages. Tap a tab or swipe left/right
 * to switch. Meant for use inside <Screen>: the vertical scroll stays with the
 * screen. The pager is as tall as the page that's showing, but never shorter
 * than the space down to the bottom of the screen, so a short page can still
 * be swiped anywhere below its content.
 */
export function SwipeTabs({
  tabs,
  icons,
  children,
  initialIndex = 0,
}: {
  tabs: string[];
  /** One per tab: shown instead of the labels when they don't fit. */
  icons?: (keyof typeof Ionicons.glyphMap)[];
  children: ReactNode;
  /** The page to open on (read once, on mount). */
  initialIndex?: number;
}) {
  const pages = Children.toArray(children);
  // A touch on a swipe list holds the pages still, so the row swipes
  // instead; anywhere else the pages swipe.
  const [held, setHeld] = useState(false);
  const hold = useMemo(() => (on: boolean) => setHeld(on), []);
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(initialIndex);
  // Where the pager opens: the pager mounts once its width is known.
  const [startIndex] = useState(initialIndex);
  // Set while a tapped tab scrolls into place, so the pages it passes don't
  // flash as active on the way.
  const target = useRef<number | null>(null);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<number[]>([]);
  const pageWidth = width + GUTTER * 2;
  // The pill bar's p-1 padding takes 8pt.
  const iconsOnly = !!icons && width > 0 && (width - 8) / tabs.length < MIN_LABEL_TAB;
  // Where the pager starts on screen, to stretch it to the bottom.
  const pagerBoxRef = useRef<View>(null);
  const [pagerTop, setPagerTop] = useState<number | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const fill = pagerTop === null ? 0 : Math.max(0, windowHeight - pagerTop - insets.bottom - GUTTER);
  const pagerHeight =
    heights[index] === undefined ? undefined : Math.max(heights[index]!, fill);

  const go = (i: number) => {
    target.current = i;
    setIndex(i);
    scrollRef.current?.scrollTo({ x: i * pageWidth, animated: true });
  };

  return (
    <View className="gap-4" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View className="flex-row rounded-full bg-gray-100 p-1" accessibilityRole="tablist">
        {tabs.map((t, i) => {
          const active = i === index;
          return (
            <Pressable
              key={t}
              onPress={() => go(i)}
              accessibilityRole="tab"
              accessibilityLabel={t}
              accessibilityState={{ selected: active }}
              className={`flex-1 items-center rounded-full py-2 ${active ? 'bg-white shadow-sm' : ''}`}
            >
              {iconsOnly && icons?.[i] ? (
                <Ionicons
                  name={icons[i]}
                  size={20}
                  color={active ? colors.brand[700] : colors.gray[600]}
                />
              ) : (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className={`text-sm ${active ? 'font-semibold text-brand-700' : 'font-medium text-gray-600'}`}
                >
                  {t}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {width > 0 ? (
        // Measured on every layout (the tabs above can shift it) to find how
        // far the pager can stretch toward the bottom of the screen.
        <View
          ref={pagerBoxRef}
          onLayout={() => pagerBoxRef.current?.measureInWindow((_x, y) => setPagerTop(y))}
        >
          <ScrollView
            ref={scrollRef}
            horizontal
            contentOffset={{ x: startIndex * pageWidth, y: 0 }}
            pagingEnabled
            scrollEnabled={!held}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            // Switch the active tab as soon as a swipe passes halfway.
            onScroll={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
              if (target.current !== null) {
                if (i === target.current) target.current = null;
                return;
              }
              if (i !== index && i >= 0 && i < pages.length) setIndex(i);
            }}
            // Pages keep their own height (not stretched to the tallest one).
            contentContainerStyle={{ alignItems: 'flex-start' }}
            // A finger on the pager takes over from any tap-driven scroll.
            onScrollBeginDrag={() => {
              target.current = null;
            }}
            style={{
              marginHorizontal: -GUTTER,
              height: pagerHeight,
            }}
          >
            {pages.map((page, i) => (
              <View
                key={i}
                className="gap-4"
                style={{ width: pageWidth, paddingHorizontal: GUTTER }}
                onLayout={(e) => {
                  const h = e.nativeEvent.layout.height;
                  setHeights((prev) => {
                    if (prev[i] === h) return prev;
                    const next = [...prev];
                    next[i] = h;
                    return next;
                  });
                }}
              >
                <PagerHold.Provider value={hold}>{page}</PagerHold.Provider>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
