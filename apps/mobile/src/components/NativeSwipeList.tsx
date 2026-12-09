import { type ReactElement } from 'react';
import { Image as RNImage, Platform, View } from 'react-native';
import {
  Button,
  HStack,
  Host,
  Image,
  List,
  RNHostView,
  Section,
  Spacer,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listStyle,
  scrollContentBackground,
  scrollDisabled,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Host as ComposeHost } from '@expo/ui/jetpack-compose';
import type { SFSymbol } from 'sf-symbols-typescript';
import { colors } from '@bankingbook/ui';

import { Avatar, avatarSource } from './Avatar';
import { SwipeListView, type NativeSwipeRowData } from '../../modules/swipe-list';

/** A swipe action. Both platforms run it on a full swipe; iOS also shows it
 *  as a button when the row is swiped part way. */
export interface SwipeListAction {
  label: string;
  /** SF Symbol (iOS). */
  sf: SFSymbol;
  /** Material icon (Android, see modules/swipe-list). */
  md: 'delete' | 'edit' | 'share' | 'leave' | 'read' | 'unread';
  color: string;
  destructive?: boolean;
  onPress: () => void;
}

export interface SwipeListRow {
  id: string;
  title: string;
  /** Smaller lines under the title. */
  lines?: string[];
  /** Coloured text on the right, e.g. a status. */
  badge?: { label: string; color: string };
  /** Avatar preset; leave out for no picture (no gap either). */
  avatar?: string;
  /** A ✓ on the right (the open book). */
  checked?: boolean;
  /** Notifications: unread rows get a dot and a tint. Leave out for none. */
  unread?: boolean;
  onPress?: () => void;
  /** Revealed by swiping right. */
  leading?: SwipeListAction;
  /** Revealed by swiping left. */
  trailing?: SwipeListAction;
}

const INK = colors.gray[900];
const MUTED = colors.gray[500];
const UNREAD_TINT = '#F0F6FF';
const AVATAR = 36;
const TITLE_H = 21;
const LINE_H = 17;
const ROW_PAD = 11;

/** Height of a row's content in a fixed-height (embedded) list. */
function contentHeight(r: SwipeListRow) {
  return Math.max(r.avatar ? AVATAR : 0, TITLE_H + LINE_H * (r.lines?.length ?? 0));
}

/**
 * A native list in one card, with native swipe actions: SwiftUI `List` +
 * `swipeActions` on iOS (as Mail and Messages), Material 3 swipe-to-dismiss on
 * Android (as Gmail). A full swipe runs that side's action, and a swipe is
 * never taken as a tap.
 *
 * `extra` rows (plain React Native, e.g. an invite with buttons) come first in
 * the same card. `fill` (iOS): the list fills its parent and scrolls itself,
 * so rows can be any height; elsewhere the rows are one-line and fixed height
 * so the list can sit inside a page.
 */
export function NativeSwipeList({
  rows,
  extra = [],
  fill = false,
}: {
  rows: SwipeListRow[];
  extra?: ReactElement[];
  fill?: boolean;
}) {
  if (Platform.OS === 'ios') return <IosList rows={rows} extra={extra} fill={fill} />;
  return <AndroidList rows={rows} extra={extra} />;
}

function IosList({ rows, extra, fill }: { rows: SwipeListRow[]; extra: ReactElement[]; fill: boolean }) {
  const items = rows.map((r) => <IosRow key={r.id} row={r} fixed={!fill} />);
  if (fill) {
    // Insets grouped: the native card, margins included.
    return (
      <Host style={{ flex: 1 }} colorScheme="light">
        <List modifiers={[listStyle('insetGrouped'), scrollContentBackground('hidden')]}>
          <Section>
            {extra.map((node, i) => (
              <RNHostView key={`extra-${i}`} matchContents={{ vertical: true }}>
                {node}
              </RNHostView>
            ))}
            {items}
          </Section>
        </List>
      </Host>
    );
  }
  // Inside a page: our own card around a fixed-height plain list.
  const height = rows.reduce((h, r) => h + contentHeight(r) + ROW_PAD * 2 + 1, 0);
  return (
    <View className="overflow-hidden rounded-3xl border border-gray-100 bg-white">
      {extra.map((node, i) => (
        <View key={i} className="border-b border-gray-100">
          {node}
        </View>
      ))}
      {rows.length > 0 ? (
        <Host style={{ height }} colorScheme="light">
          <List modifiers={[listStyle('plain'), scrollDisabled(true), scrollContentBackground('hidden')]}>
            {items}
          </List>
        </Host>
      ) : null}
    </View>
  );
}

function IosAction({ action }: { action: SwipeListAction }) {
  return (
    <Button
      label={action.label}
      systemImage={action.sf}
      role={action.destructive ? 'destructive' : undefined}
      onPress={action.onPress}
      modifiers={action.destructive ? undefined : [tint(action.color)]}
    />
  );
}

function IosRow({ row, fixed }: { row: SwipeListRow; fixed: boolean }) {
  const content = (
    <HStack spacing={12} modifiers={fixed ? [frame({ height: contentHeight(row) })] : undefined}>
      {row.unread !== undefined ? (
        <Image systemName="circle.fill" size={8} color={row.unread ? colors.income : 'clear'} />
      ) : null}
      {row.avatar ? (
        <RNHostView matchContents>
          <View pointerEvents="none" style={{ width: AVATAR, height: AVATAR }}>
            <Avatar name={row.avatar} size={AVATAR} />
          </View>
        </RNHostView>
      ) : null}
      <VStack alignment="leading" spacing={2}>
        <Text
          modifiers={[
            font({ size: 16, weight: 'medium' }),
            foregroundStyle(INK),
            ...(fixed ? [lineLimit(1)] : []),
          ]}
        >
          {row.title}
        </Text>
        {(row.lines ?? []).map((l, i) => (
          <Text
            key={i}
            modifiers={[font({ size: 13 }), foregroundStyle(MUTED), ...(fixed ? [lineLimit(1)] : [])]}
          >
            {l}
          </Text>
        ))}
      </VStack>
      <Spacer />
      {row.badge ? (
        <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(row.badge.color)]}>
          {row.badge.label}
        </Text>
      ) : null}
      {row.checked ? <Image systemName="checkmark" size={16} color={colors.brand.DEFAULT} /> : null}
    </HStack>
  );
  return (
    <SwipeActions
      modifiers={[
        listRowInsets({ top: ROW_PAD, bottom: ROW_PAD, leading: 16, trailing: 16 }),
        listRowBackground(row.unread ? UNREAD_TINT : colors.white),
      ]}
    >
      {/* A row button: highlights on tap like any list row, and a swipe never
          counts as a tap. */}
      {row.onPress ? <Button onPress={row.onPress}>{content}</Button> : content}
      {row.trailing ? (
        <SwipeActions.Actions edge="trailing">
          <IosAction action={row.trailing} />
        </SwipeActions.Actions>
      ) : null}
      {row.leading ? (
        <SwipeActions.Actions edge="leading">
          <IosAction action={row.leading} />
        </SwipeActions.Actions>
      ) : null}
    </SwipeActions>
  );
}

function AndroidList({ rows, extra }: { rows: SwipeListRow[]; extra: ReactElement[] }) {
  const toData = (a?: SwipeListAction) => (a ? { label: a.label, icon: a.md, color: a.color } : undefined);
  const data: NativeSwipeRowData[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    lines: r.lines,
    badge: r.badge?.label,
    badgeColor: r.badge?.color,
    avatarUri: r.avatar ? RNImage.resolveAssetSource(avatarSource(r.avatar)).uri : undefined,
    checked: r.checked,
    unread: r.unread,
    tappable: !!r.onPress,
    leading: toData(r.leading),
    trailing: toData(r.trailing),
  }));
  const find = (id: string) => rows.find((r) => r.id === id);
  return (
    <View className="overflow-hidden rounded-3xl border border-gray-100 bg-white">
      {extra.map((node, i) => (
        <View key={i} className="border-b border-gray-100">
          {node}
        </View>
      ))}
      {rows.length > 0 && SwipeListView ? (
        <ComposeHost matchContents={{ vertical: true }}>
          <SwipeListView
            rowsJson={JSON.stringify(data)}
            onRowPress={(e) => find(e.nativeEvent.id)?.onPress?.()}
            onRowAction={(e) => {
              const row = find(e.nativeEvent.id);
              (e.nativeEvent.edge === 'leading' ? row?.leading : row?.trailing)?.onPress();
            }}
          />
        </ComposeHost>
      ) : null}
    </View>
  );
}
