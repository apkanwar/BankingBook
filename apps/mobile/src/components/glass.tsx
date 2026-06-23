import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle, type StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';

/** Dark wash so glass chrome reads dark over the light app (see GlassSurface). */
export const DARK_TINT = 'rgba(28,28,30,0.84)';

/**
 * True on iOS 26+ builds compiled with Liquid Glass support; false elsewhere.
 * Guarded so a dev build that predates `expo-glass-effect` degrades to the
 * styled fallback instead of red-screening at import time.
 */
export const HAS_GLASS = (() => {
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
})();

/**
 * Floating liquid-glass surface. Renders a native `GlassView` on supported
 * iOS, and a styled translucent card everywhere else so the floating chrome
 * still reads as a raised pill on Android / older iOS.
 */
export function GlassSurface({
  children,
  style,
  interactive = true,
  colorScheme,
  tintColor,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  /** Force the glass tint light/dark independent of the app theme. */
  colorScheme?: 'light' | 'dark';
  /**
   * Color wash applied to the glass. Needed to make a surface read as dark over
   * a light app background — translucent glass alone takes on its backdrop, so
   * `colorScheme="dark"` isn't enough on its own.
   */
  tintColor?: string;
}) {
  if (HAS_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        isInteractive={interactive}
        colorScheme={colorScheme ?? 'auto'}
        tintColor={tintColor}
        style={[{ overflow: 'hidden' }, style]}
      >
        {children}
      </GlassView>
    );
  }
  const dark = colorScheme === 'dark' || !!tintColor;
  return (
    <View
      style={[
        {
          overflow: 'hidden',
          backgroundColor: dark ? 'rgba(28,28,30,0.92)' : 'rgba(255,255,255,0.88)',
          borderWidth: 1,
          borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)',
          shadowColor: '#000',
          shadowOpacity: dark ? 0.3 : 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Dark liquid-glass circular icon button for modal / screen headers. */
export function GlassIconButton({
  icon,
  onPress,
  size = 40,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  size?: number;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={8} className="active:opacity-70">
      <GlassSurface
        colorScheme="dark"
        tintColor={DARK_TINT}
        style={{ width: size, height: size, borderRadius: 999 }}
      >
        <View className="flex-1 items-center justify-center">
          <Ionicons name={icon} size={20} color="#ffffff" />
        </View>
      </GlassSurface>
    </Pressable>
  );
}

/** Dark liquid-glass circular close (✕) button for modal headers. */
export function GlassCloseButton({ onPress, size = 40 }: { onPress: () => void; size?: number }) {
  return <GlassIconButton icon="close" onPress={onPress} size={size} />;
}
