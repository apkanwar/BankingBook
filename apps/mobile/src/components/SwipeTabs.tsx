import { Children, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

/** Matches Screen's p-4: the pager bleeds into it so each page keeps the same
 *  side gutter while swiping. */
const GUTTER = 16;

/**
 * Pill tabs over horizontally swipeable pages. Tap a tab or swipe left/right
 * to switch. Meant for use inside <Screen>: the vertical scroll stays with the
 * screen, and the pager takes the height of the page that's showing so a short
 * page doesn't leave the screen scrolling into blank space.
 */
export function SwipeTabs({ tabs, children }: { tabs: string[]; children: ReactNode }) {
  const pages = Children.toArray(children);
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  // Set while a tapped tab scrolls into place, so the pages it passes don't
  // flash as active on the way.
  const target = useRef<number | null>(null);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<number[]>([]);
  const pageWidth = width + GUTTER * 2;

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
              accessibilityState={{ selected: active }}
              className={`flex-1 items-center rounded-full py-2 ${active ? 'bg-white shadow-sm' : ''}`}
            >
              <Text
                className={`text-sm ${active ? 'font-semibold text-brand-700' : 'font-medium text-gray-600'}`}
              >
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {width > 0 ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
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
            height: heights[index],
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
              {page}
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
