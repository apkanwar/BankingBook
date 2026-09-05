import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isEmojiIcon, type QuickActionIcon } from '@bankingbook/core';

type IconName = keyof typeof Ionicons.glyphMap;

/** Curated key → Ionicons glyph. Every QUICK_ACTION_ICONS key must appear here. */
const ICONS: Record<QuickActionIcon, IconName> = {
  coffee: 'cafe',
  cart: 'cart',
  basket: 'basket',
  restaurant: 'restaurant',
  pizza: 'pizza',
  beer: 'beer',
  'ice-cream': 'ice-cream',
  // Ionicons has no fuel pump; its gauge is the closest read for a gas fill-up.
  fuel: 'speedometer',
  car: 'car-sport',
  bus: 'bus',
  train: 'train',
  plane: 'airplane',
  home: 'home',
  wifi: 'wifi',
  phone: 'phone-portrait',
  shirt: 'shirt',
  gift: 'gift',
  paw: 'paw',
  medkit: 'medkit',
  fitness: 'barbell',
  book: 'book',
  film: 'film',
  music: 'musical-notes',
  game: 'game-controller',
  scissors: 'cut',
  tools: 'construct',
  card: 'card',
  wallet: 'wallet',
  receipt: 'receipt',
  bank: 'business',
};

/** Renders a quick action's glyph: an Ionicon for a curated key, or the emoji
 *  character itself sized to match. */
export function QuickActionGlyph({
  icon,
  color,
  size = 24,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  if (isEmojiIcon(icon)) {
    return <Text style={{ fontSize: size, lineHeight: size * 1.2 }}>{icon}</Text>;
  }
  return <Ionicons name={ICONS[icon as QuickActionIcon]} size={size} color={color} />;
}
