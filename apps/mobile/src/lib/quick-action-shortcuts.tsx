/**
 * Publishes the user's quick actions as home-screen shortcuts (long-press the
 * app icon). Must live below BudgetProvider — the root layout can't see the
 * store — so it's mounted in (app)/_layout alongside the Siri mirrors.
 *
 * Tapping a shortcut deep-links to /quick-action?id=…, which fires it once the
 * store has hydrated. Routing is handled by useQuickActionRouting() in the same
 * layout, which navigates to `params.href`.
 */

import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as QuickActions from 'expo-quick-actions';
import type { SFSymbol } from 'sf-symbols-typescript';
import { isEmojiIcon, type QuickActionIcon } from '@bankingbook/core';

import { quickActionLabel } from '@/lib/quick-action-run';
import { useStore } from '@/lib/store';

/**
 * Curated icon key → SF Symbol. iOS only. Typed as SFSymbol rather than string
 * so a name that doesn't exist fails the build — `Action.icon` itself has a
 * `(string & {})` escape hatch and would silently accept a typo.
 */
const SF_SYMBOL: Record<QuickActionIcon, SFSymbol> = {
  coffee: 'cup.and.saucer.fill',
  cart: 'cart.fill',
  basket: 'basket.fill',
  restaurant: 'fork.knife',
  pizza: 'fork.knife',
  beer: 'wineglass.fill',
  'ice-cream': 'birthday.cake.fill',
  fuel: 'fuelpump.fill',
  car: 'car.fill',
  bus: 'bus.fill',
  train: 'tram.fill',
  plane: 'airplane',
  home: 'house.fill',
  wifi: 'wifi',
  phone: 'iphone',
  shirt: 'tshirt.fill',
  gift: 'gift.fill',
  paw: 'pawprint.fill',
  medkit: 'cross.case.fill',
  fitness: 'figure.run',
  book: 'book.fill',
  film: 'film.fill',
  music: 'music.note',
  game: 'gamecontroller.fill',
  scissors: 'scissors',
  tools: 'wrench.and.screwdriver.fill',
  card: 'creditcard.fill',
  wallet: 'wallet.pass.fill',
  receipt: 'doc.plaintext.fill',
  bank: 'building.columns.fill',
};

/** Emoji glyphs have no SF Symbol equivalent, so they fall back to a generic one. */
const FALLBACK_SYMBOL: SFSymbol = 'bolt.fill';

function iconFor(icon: string): string {
  // Android: a drawable per curated key, rendered from the same Ionicons glyph
  // as the dashboard tile (assets/images/shortcuts, registered as
  // `androidIcons` in app.json); emoji get a bolt, like iOS.
  if (Platform.OS === 'android') {
    return isEmojiIcon(icon) ? 'qa_emoji' : `qa_${icon.replace(/-/g, '_')}`;
  }
  const symbol = isEmojiIcon(icon)
    ? FALLBACK_SYMBOL
    : (SF_SYMBOL[icon as QuickActionIcon] ?? FALLBACK_SYMBOL);
  return `symbol:${symbol}`;
}

export function QuickActionShortcuts() {
  const { quickActions, loading } = useStore();

  useEffect(() => {
    // Don't publish an empty list while hydrating — that would clear the
    // shortcuts on every cold start before the store arrives.
    if (loading) return;
    void QuickActions.setItems(
      quickActions.map((a) => ({
        id: a.id,
        title: quickActionLabel(a),
        icon: iconFor(a.icon),
        params: { href: `/quick-action?id=${a.id}` },
      })),
    );
  }, [quickActions, loading]);

  return null;
}
