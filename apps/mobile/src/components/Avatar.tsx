import {
  Image,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { toAvatarPreset, type AvatarPreset } from '@bankingbook/core';

// Preset images shipped in the app, keyed by name (see AVATAR_PRESETS in core).
const IMAGES: Record<AvatarPreset, ImageSourcePropType> = {
  Astro: require('../../assets/profile/Astro.png'),
  Bolt: require('../../assets/profile/Bolt.png'),
  Camera: require('../../assets/profile/Camera.png'),
  Car: require('../../assets/profile/Car.png'),
  Chess: require('../../assets/profile/Chess.png'),
  Coffee: require('../../assets/profile/Coffee.png'),
  Game: require('../../assets/profile/Game.png'),
  Rocket: require('../../assets/profile/Rocket.png'),
};

export function avatarSource(name: string): ImageSourcePropType {
  return IMAGES[toAvatarPreset(name)];
}

/** Round preset profile picture. */
export function Avatar({
  name,
  size,
  style,
}: {
  name: string;
  size: number;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={avatarSource(name)}
      style={[{ width: size, height: size, borderRadius: size / 2 }, style]}
    />
  );
}
