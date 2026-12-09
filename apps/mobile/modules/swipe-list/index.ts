import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';

/** One row as the Android view reads it (sent as JSON). */
export interface NativeSwipeRowData {
  id: string;
  title: string;
  lines?: string[];
  badge?: string;
  badgeColor?: string;
  avatarUri?: string;
  checked?: boolean;
  unread?: boolean;
  tappable?: boolean;
  dotColor?: string;
  selecting?: boolean;
  selected?: boolean;
  background?: string;
  textColor?: string;
  buttonLabel?: string;
  leading?: { label: string; icon: string; color: string };
  trailing?: { label: string; icon: string; color: string };
}

type Props = {
  rowsJson: string;
  onRowPress?: (e: { nativeEvent: { id: string } }) => void;
  onRowButton?: (e: { nativeEvent: { id: string } }) => void;
  onRowLongPress?: (e: { nativeEvent: { id: string } }) => void;
  onRowAction?: (e: { nativeEvent: { id: string; edge: 'leading' | 'trailing' } }) => void;
  style?: StyleProp<ViewStyle>;
};

/** Android only: a Jetpack Compose list with Material swipe-to-dismiss rows.
 *  Must be the direct child of @expo/ui's jetpack-compose <Host>. */
export const SwipeListView: ComponentType<Props> | null =
  Platform.OS === 'android' ? requireNativeView('SwipeList', 'SwipeListView') : null;
