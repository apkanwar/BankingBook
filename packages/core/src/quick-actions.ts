/**
 * Dashboard quick actions: up to 4 one-tap tiles the user configures once and
 * then fires from the dashboard without opening a form.
 *
 * Core owns the *keys* (icon names, swatches) so web and mobile can never offer
 * different sets; each app maps a key to its own icon library — lucide-react on
 * web, Ionicons on mobile — the same split as AVATAR_PRESETS.
 *
 * The configuration itself lives on `profiles.quick_actions` (jsonb), so a set
 * built on one device shows up on the other.
 */

/** Four actions plus the edit button fills one row of five tiles exactly. It is
 *  also iOS's cap on dynamic home-screen shortcuts (QuickActions.maxCount). */
export const MAX_QUICK_ACTIONS = 4;

/**
 * Curated icon keys. Every key must exist in BOTH icon maps
 * (apps/web/src/components/QuickActionsCard.tsx and the mobile twin) — adding a
 * key here without adding it there falls back to a generic glyph.
 *
 * KEEP THE COUNT A MULTIPLE OF 6: both editors lay the grid out in fixed rows of
 * six, so any other count leaves a ragged last row.
 */
export const QUICK_ACTION_ICONS = [
  "coffee",
  "cart",
  "basket",
  "restaurant",
  "pizza",
  "beer",
  "ice-cream",
  "fuel",
  "car",
  "bus",
  "train",
  "plane",
  "home",
  "wifi",
  "phone",
  "shirt",
  "gift",
  "paw",
  "medkit",
  "fitness",
  "book",
  "film",
  "music",
  "game",
  "scissors",
  "tools",
  "card",
  "wallet",
  "receipt",
  "bank",
] as const;

export type QuickActionIcon = (typeof QUICK_ACTION_ICONS)[number];

/**
 * Emoji offered as tile glyphs, as an alternative to the curated icons. Picking
 * from a grid rather than typing is deliberate: React Native can't force the
 * emoji keyboard open (iOS exposes no API for it), so a text field could never
 * guarantee the value is exactly one emoji.
 *
 * KEEP THE COUNT A MULTIPLE OF 6 — same fixed-row grid as QUICK_ACTION_ICONS.
 */
export const QUICK_ACTION_EMOJI = [
  "☕", "🍕", "🍺", "🍦", "🍔", "🌮",
  "⛽", "🚗", "🚌", "🚆", "✈️", "🚕",
  "🏠", "📶", "📱", "💡", "👕", "🎁",
  "🐾", "💊", "🏋️", "📚", "🎬", "🎵",
  "🎮", "✂️", "🔧", "💳", "👛", "🧾",
  "🏦", "🛒", "🎯", "🍷", "🧴", "🌐",
] as const;

/**
 * Tile background swatches. These are chrome, not category data, so unlike
 * CATEGORY_PALETTE they're free to reuse the app's semantic blue/green/red/yellow.
 */
export const QUICK_ACTION_COLORS = [
  "#F5B301", // brand
  "#F97316", // orange
  "#E74C3C", // red
  "#EC4899", // pink
  "#8B5CF6", // violet
  "#4F86C6", // income blue
  "#14B8A6", // teal
  "#2ECC71", // green
  "#64748B", // slate
  "#1F2933", // brand-dark
] as const;

export const DEFAULT_QUICK_ACTION_COLOR: string = QUICK_ACTION_COLORS[0];
export const DEFAULT_QUICK_ACTION_ICON: QuickActionIcon = "cart";

/** True when `icon` is a curated key; false means it's a literal emoji character. */
export function isQuickActionIcon(icon: string): icon is QuickActionIcon {
  return (QUICK_ACTION_ICONS as readonly string[]).includes(icon);
}

/** True when `icon` should be rendered as text (an emoji) rather than a glyph. */
export function isEmojiIcon(icon: string): boolean {
  return !isQuickActionIcon(icon);
}

/**
 * Glyph color for a tile background: white on dark swatches, brand-dark on light
 * ones. Shared so the two apps can't disagree about where the threshold sits.
 * Uses sRGB relative luminance (WCAG) with a 0.5 cut, chosen so the brand yellow
 * (0.52) keeps the dark glyph it already gets from `bg-brand`/`text-brand-dark`
 * while the green just below it (0.45) flips to white.
 */
export function quickActionForeground(bg: string): string {
  const hex = bg.replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  const n = Number.parseInt(full, 16);
  if (full.length !== 6 || Number.isNaN(n)) return "#FFFFFF";
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.5 ? "#1F2933" : "#FFFFFF";
}
