"use client";

import {
  Beer,
  BookOpen,
  Bus,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  Home,
  IceCreamCone,
  Landmark,
  Music,
  PawPrint,
  Pill,
  Pizza,
  Plane,
  Receipt,
  Scissors,
  Shirt,
  ShoppingBasket,
  ShoppingCart,
  Smartphone,
  TrainFront,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { isEmojiIcon, type QuickActionIcon } from "@bankingbook/core";

/** Curated key → lucide component. Every QUICK_ACTION_ICONS key must appear here. */
const ICONS: Record<QuickActionIcon, LucideIcon> = {
  coffee: Coffee,
  cart: ShoppingCart,
  basket: ShoppingBasket,
  restaurant: Utensils,
  pizza: Pizza,
  beer: Beer,
  "ice-cream": IceCreamCone,
  fuel: Fuel,
  car: Car,
  bus: Bus,
  train: TrainFront,
  plane: Plane,
  home: Home,
  wifi: Wifi,
  phone: Smartphone,
  shirt: Shirt,
  gift: Gift,
  paw: PawPrint,
  medkit: Pill,
  fitness: Dumbbell,
  book: BookOpen,
  film: Film,
  music: Music,
  game: Gamepad2,
  scissors: Scissors,
  tools: Wrench,
  card: CreditCard,
  wallet: Wallet,
  receipt: Receipt,
  bank: Landmark,
};

/** Renders a quick action's glyph: a lucide icon for a curated key, or the
 *  emoji character itself. `size` is a Tailwind size pair like "h-6 w-6". */
export function QuickActionGlyph({
  icon,
  color,
  size = "h-6 w-6",
  emojiSize = "text-2xl",
}: {
  icon: string;
  color: string;
  size?: string;
  emojiSize?: string;
}) {
  if (isEmojiIcon(icon)) {
    return <span className={`${emojiSize} leading-none`}>{icon}</span>;
  }
  const Icon = ICONS[icon as QuickActionIcon];
  return <Icon className={size} style={{ color }} strokeWidth={2.25} />;
}
