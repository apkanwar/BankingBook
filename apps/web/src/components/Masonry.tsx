"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

/** Two columns from Tailwind's `lg` up, one below — same as the grids it replaces. */
const TWO_COLUMNS = "(min-width: 1024px)";

function subscribeWide(onChange: () => void) {
  const mq = window.matchMedia(TWO_COLUMNS);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const getWide = () => window.matchMedia(TWO_COLUMNS).matches;
const getWideOnServer = () => false;

/**
 * Collage layout: each card drops into whichever column is shorter so far, so
 * cards of different heights pack without the holes a row grid leaves. Card
 * heights are watched live, so a card that grows or shrinks (a search, a
 * toggle, more months) re-packs the rest.
 *
 * Every card keeps the same parent in both layouts and is only repositioned —
 * never re-parented — so moving between columns doesn't remount it and its
 * state (search text, ticked items, chart picks) survives.
 */
export function Masonry({ children, gap = 24 }: { children: ReactNode; gap?: number }) {
  const wide = useSyncExternalStore(subscribeWide, getWide, getWideOnServer);
  const items = Children.toArray(children).filter(isValidElement);
  const [heights, setHeights] = useState<Record<string, number>>({});

  // One observer for every card wrapper; each wrapper reports its own height.
  const observer = useRef<ResizeObserver | null>(null);
  const getObserver = () => {
    if (!observer.current) {
      observer.current = new ResizeObserver((entries) => {
        setHeights((prev) => {
          let next = prev;
          for (const e of entries) {
            const key = (e.target as HTMLElement).dataset.masonryKey!;
            const h = (e.target as HTMLElement).offsetHeight;
            if (prev[key] !== h) {
              if (next === prev) next = { ...prev };
              next[key] = h;
            }
          }
          return next;
        });
      });
    }
    return observer.current;
  };
  const track = useCallback((el: HTMLDivElement | null) => {
    if (el) getObserver().observe(el);
    // Detached wrappers drop out of the observer when React unmounts them.
    return () => {
      if (el) observer.current?.unobserve(el);
    };
  }, []);

  // Greedy placement in source order: shorter column wins, ties go left.
  const colHeight = [0, 0];
  const placed = items.map((item) => {
    const key = String(item.key);
    const col = colHeight[0]! <= colHeight[1]! ? 0 : 1;
    const top = colHeight[col]!;
    colHeight[col]! += (heights[key] ?? 0) + gap;
    return { item, key, col, top };
  });
  const measured = placed.every((p) => heights[p.key] !== undefined);
  const height = Math.max(0, Math.max(...colHeight) - gap);

  return (
    <div
      className={wide ? "relative" : "flex flex-col"}
      style={
        wide
          ? // Hidden until every card has a height, so the first paint isn't
            // a pile of cards stacked at the top.
            { height, visibility: measured ? undefined : "hidden" }
          : { gap }
      }
    >
      {placed.map(({ item, key, col, top }) => (
        <div
          key={key}
          ref={track}
          data-masonry-key={key}
          className={wide && measured ? "motion-safe:transition-[top,left] motion-safe:duration-200" : ""}
          style={
            wide
              ? {
                  position: "absolute",
                  top,
                  left: col === 0 ? 0 : `calc(50% + ${gap / 2}px)`,
                  width: `calc(50% - ${gap / 2}px)`,
                }
              : undefined
          }
        >
          {item}
        </div>
      ))}
    </div>
  );
}
