import { useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';

export type VerticalBarEdge = 'leading' | 'trailing' | null;

/** An entry in the tab bar "+" menu; `symbol` is an SF Symbol name. */
export type TabMenuItem = { id: string; label: string; symbol: string };

interface VerticalBarNative {
  getEdge(): VerticalBarEdge;
  refresh(): void;
  setTabMenu(items: TabMenuItem[]): void;
  addListener(event: 'onChange', listener: (e: { edge: VerticalBarEdge }) => void): { remove(): void };
  addListener(event: 'onTabMenuSelect', listener: (e: { id: string }) => void): { remove(): void };
}

// Optional: missing on Android, in Expo Go, and in builds made before this module existed.
const native = requireOptionalNativeModule<VerticalBarNative>('VerticalBar');

/** Which edge iOS 27.1's vertical bar (iPhone Duo) is on, or null when there is none. */
export function useVerticalBar(): { edge: VerticalBarEdge } {
  const [edge, setEdge] = useState<VerticalBarEdge>(() => native?.getEdge() ?? null);
  useEffect(() => {
    if (!native) return;
    const sub = native.addListener('onChange', (e) => setEdge(e.edge ?? null));
    // The root view controller may have reported before this mounted.
    setEdge(native.getEdge() ?? null);
    return () => sub.remove();
  }, []);
  return { edge };
}

/** Ask UIKit to re-resolve which tab bar / navigation bar owns the vertical bar. */
export function refreshVerticalBar() {
  native?.refresh();
}

/**
 * Regular iPhones: give the native tab bar's split-off "+" tab a native menu
 * of `items` (null for none), calling `onSelect` with the chosen id. Without
 * the module the "+" tab keeps its own press handler.
 */
export function useTabMenu(items: TabMenuItem[] | null, onSelect: (id: string) => void) {
  useEffect(() => {
    if (!native || !items) return;
    native.setTabMenu(items);
    const sub = native.addListener('onTabMenuSelect', (e) => onSelect(e.id));
    return () => {
      sub.remove();
      native.setTabMenu([]);
    };
  }, [items, onSelect]);
}
