/**
 * Preset profile pictures. Every user is randomly assigned one at signup and can
 * change it from the profile page. The name maps to an image file shipped in
 * each app (apps/web/public/profile/<name>.png, apps/mobile/assets/profile).
 */
export const AVATAR_PRESETS = [
  "Astro",
  "Bolt",
  "Camera",
  "Car",
  "Chess",
  "Coffee",
  "Game",
  "Rocket",
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

/** Fallback used when a stored avatar is missing/unrecognized. */
export const DEFAULT_AVATAR: AvatarPreset = "Astro";

/** Coerce an arbitrary stored value to a known preset. */
export function toAvatarPreset(value: string | null | undefined): AvatarPreset {
  return AVATAR_PRESETS.includes(value as AvatarPreset)
    ? (value as AvatarPreset)
    : DEFAULT_AVATAR;
}
