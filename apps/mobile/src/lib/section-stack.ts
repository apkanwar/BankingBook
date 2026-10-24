import { useCallback } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';

/**
 * Keeps the Details stack at [menu, section]. Sections never open each other,
 * but the open-landscape sidebar jumps between them, which would otherwise
 * pile them up, so after rotating back to the tab bar the back button walked
 * through every section visited instead of returning to the Details menu.
 * Call from each section screen (or a section's layout, for nested stacks).
 */
export function useSectionStack() {
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(() => {
      const state = navigation.getState();
      if (!state || state.routes.length <= 2) return;
      const top = state.routes[state.index];
      const menu = state.routes.find((r) => r.name === 'index');
      // The root param list types route names as `never` here; these are the
      // stack's own routes, so reuse reset's parameter type.
      navigation.reset({
        ...state,
        index: menu && menu !== top ? 1 : 0,
        routes: menu && menu !== top ? [menu, top] : [top],
      } as Parameters<typeof navigation.reset>[0]);
    }, [navigation]),
  );
}
