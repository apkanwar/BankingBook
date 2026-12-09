import { useState, type ReactElement, type ReactNode } from 'react';
import { Image as RNImage, Platform, View, type ImageSourcePropType } from 'react-native';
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
  buttonBorderShape,
  buttonStyle,
  controlSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  environment,
  listRowSeparator,
  listStyle,
  scrollContentBackground,
  scrollDisabled,
  tag,
  tint,
  useScrollGeometryChange,
} from '@expo/ui/swift-ui/modifiers';
import { Host as ComposeHost } from '@expo/ui/jetpack-compose';
import type { SFSymbol } from 'sf-symbols-typescript';
import { colors } from '@bankingbook/ui';

import { Avatar, avatarSource } from './Avatar';
import { SwipeListView, type NativeSwipeRowData } from '../../modules/swipe-list';
import { usePagerHold } from './SwipeTabs';

/** A swipe action. Both platforms run it on a full swipe; iOS also shows it
 *  as a button when the row is swiped part way. */
export interface SwipeListAction {
  label: string;
  /** SF Symbol (iOS). */
  sf: SFSymbol;
  /** Material icon (Android, see modules/swipe-list). */
  md: 'delete' | 'edit' | 'share' | 'leave' | 'read' | 'unread';
  color: string;
  /** A delete-like action. Drawn in its colour, not with iOS's destructive
   *  role: that role makes the list drop the row at once, before a confirm
   *  can be cancelled. */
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
  /** A small colour dot before the title (an expense's category). */
  dot?: string;
  /** An image in place of the avatar (e.g. the savings piggy bank). */
  icon?: ImageSourcePropType;
  /** A coloured row (an invite, the savings advice): picture and title on
   *  one line, then the lines and the button from the left edge, as on web. */
  tone?: { background: string; text: string };
  /** A button under the lines (toned rows). */
  button?: { label: string; onPress: () => void };
  /** Notifications: unread rows get a dot and a tint. Leave out for none. */
  unread?: boolean;
  onPress?: () => void;
  /** Revealed by swiping right. */
  leading?: SwipeListAction;
  /** Revealed by swiping left. */
  trailing?: SwipeListAction;
}

/** A plain React Native row in the same list, before the swipe rows (an
 *  invite with buttons, the savings advice). */
export interface SwipeListExtra {
  key: string;
  node: ReactElement;
  /** Fills the whole row (iOS draws the row's own background). */
  background?: string;
  /** Revealed by swiping right (iOS). */
  leading?: SwipeListAction;
  /** Revealed by swiping left (iOS). */
  trailing?: SwipeListAction;
}

/** Select mode: native selection circles (iOS edit mode) or checkboxes
 *  (Android). Taps toggle rows and swipes are off. */
export interface SwipeListSelection {
  selecting: boolean;
  selected: string[];
  onChange: (ids: string[]) => void;
  /** Android: a long-press starts select mode, like Gmail. */
  onLongPress?: (id: string) => void;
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
  // (A dot is smaller than a line, so it never changes the height.)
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
  selection,
}: {
  rows: SwipeListRow[];
  extra?: SwipeListExtra[];
  fill?: boolean;
  selection?: SwipeListSelection;
}) {
  const list =
    Platform.OS === 'ios' ? (
      <IosList rows={rows} extra={extra} fill={fill} selection={selection} />
    ) : (
      <AndroidList rows={rows} extra={extra} selection={selection} />
    );
  return <HoldPages fill={fill}>{list}</HoldPages>;
}

/** Inside SwipeTabs (Profile), a touch on the list holds the pages still so
 *  the row swipes, not the page; anywhere else the pages swipe as usual. */
function HoldPages({ fill, children }: { fill: boolean; children: ReactNode }) {
  const hold = usePagerHold();
  return (
    <View
      style={fill ? { flex: 1 } : undefined}
      onTouchStart={() => hold(true)}
      onTouchEnd={() => hold(false)}
      onTouchCancel={() => hold(false)}
    >
      {children}
    </View>
  );
}

/** Plain React Native extras at the top of an embedded card. */
function CardExtras({ extra, rowsFollow }: { extra: SwipeListExtra[]; rowsFollow: boolean }) {
  return extra.map((x, i) => (
    <View
      key={x.key}
      // No line under the last row of the card.
      className={i < extra.length - 1 || rowsFollow ? 'border-b border-gray-100' : ''}
      style={x.background ? { backgroundColor: x.background } : undefined}
    >
      {x.node}
    </View>
  ));
}

function IosList({
  rows,
  extra,
  fill,
  selection,
}: {
  rows: SwipeListRow[];
  extra: SwipeListExtra[];
  fill: boolean;
  selection?: SwipeListSelection;
}) {
  const selecting = !!selection?.selecting;
  const items = rows.map((r, i) => (
    <IosRow key={r.id} row={r} fixed={!fill} last={i === rows.length - 1} selecting={selecting} />
  ));
  // Selection is only wired up while selecting: outside edit mode a tap opens
  // the row instead.
  const listProps = selecting
    ? {
        selection: selection!.selected,
        onSelectionChange: (ids: (string | number)[]) => selection!.onChange(ids.map(String)),
      }
    : {};
  const editMode = environment('editMode', selecting ? 'active' : 'inactive');
  // In a page, the list is as tall as its rows: SwiftUI reports the real
  // height (iOS 18+); until then, and on iOS 17, an estimate.
  const [measured, setMeasured] = useState<number | null>(null);
  const geometry = useScrollGeometryChange((g) => {
    if (g.contentHeight > 0) setMeasured((h) => (h === g.contentHeight ? h : g.contentHeight));
  });
  if (fill) {
    // Insets grouped: the native card, margins included.
    return (
      <Host style={{ flex: 1 }} colorScheme="light">
        <List
          {...listProps}
          modifiers={[listStyle('insetGrouped'), scrollContentBackground('hidden'), editMode]}
        >
          <Section>
            {extra.map((x) => (
              <IosExtra key={x.key} extra={x} />
            ))}
            {items}
          </Section>
        </List>
      </Host>
    );
  }
  // Inside a page: our own card around a fixed-height plain list.
  const estimate = rows.reduce((h, r) => h + contentHeight(r) + ROW_PAD * 2 + 1, 0);
  const height = measured ?? estimate;
  return (
    <View className="overflow-hidden rounded-3xl border border-gray-100 bg-white">
      <CardExtras extra={extra} rowsFollow={rows.length > 0} />
      {rows.length > 0 ? (
        <Host style={{ height }} colorScheme="light">
          <List
            {...listProps}
            modifiers={[
              listStyle('plain'),
              scrollDisabled(true),
              scrollContentBackground('hidden'),
              editMode,
              ...(geometry ? [geometry] : []),
            ]}
          >
            {items}
          </List>
        </Host>
      ) : null}
    </View>
  );
}

/** A React Native row in a native list: edge to edge (its own background
 *  fills the row), with an optional swipe. */
function IosExtra({ extra }: { extra: SwipeListExtra }) {
  return (
    <SwipeActions
      modifiers={[
        listRowInsets({ top: 0, bottom: 0, leading: 0, trailing: 0 }),
        listRowBackground(extra.background ?? colors.white),
      ]}
    >
      <RNHostView matchContents={{ vertical: true }}>{extra.node}</RNHostView>
      {extra.trailing ? (
        <SwipeActions.Actions edge="trailing">
          <IosAction action={extra.trailing} />
        </SwipeActions.Actions>
      ) : null}
      {extra.leading ? (
        <SwipeActions.Actions edge="leading">
          <IosAction action={extra.leading} />
        </SwipeActions.Actions>
      ) : null}
    </SwipeActions>
  );
}

function IosAction({ action }: { action: SwipeListAction }) {
  return (
    <Button
      label={action.label}
      systemImage={action.sf}
      onPress={action.onPress}
      modifiers={[tint(action.color)]}
    />
  );
}

/** The avatar (a preset) or icon (an image), 36pt. */
function IosPicture({ row }: { row: SwipeListRow }) {
  if (!row.avatar && !row.icon) return null;
  return (
    <RNHostView matchContents>
      <View pointerEvents="none" style={{ width: AVATAR, height: AVATAR }}>
        {row.icon ? (
          <RNImage source={row.icon} style={{ width: AVATAR, height: AVATAR }} />
        ) : (
          <Avatar name={row.avatar!} size={AVATAR} />
        )}
      </View>
    </RNHostView>
  );
}

/** Toned cards and notifications: picture and title, then the lines and
 *  button from the left edge. Plain notifications keep grey body text. */
function IosTonedContent({ row }: { row: SwipeListRow }) {
  const ink = row.tone?.text ?? INK;
  const body = row.tone?.text ?? MUTED;
  return (
    <VStack alignment="leading" spacing={8}>
      <HStack spacing={12}>
        {row.unread ? <Image systemName="circle.fill" size={8} color={colors.income} /> : null}
        <IosPicture row={row} />
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(ink)]}>{row.title}</Text>
        <Spacer />
      </HStack>
      {(row.lines ?? []).map((l, i) => (
        <Text key={i} modifiers={[font({ size: 14 }), foregroundStyle(body)]}>
          {l}
        </Text>
      ))}
      {row.button ? (
        <Button
          label={row.button.label}
          onPress={row.button.onPress}
          modifiers={[
            buttonStyle('borderedProminent'),
            buttonBorderShape('capsule'),
            controlSize('small'),
            tint(colors.brand.DEFAULT),
          ]}
        />
      ) : null}
    </VStack>
  );
}

function IosRow({
  row,
  fixed,
  last,
  selecting,
}: {
  row: SwipeListRow;
  fixed: boolean;
  last: boolean;
  selecting: boolean;
}) {
  // Notifications (rows that say read or unread) share the cards' layout.
  const card = !!row.tone || row.unread !== undefined;
  const content = card ? (
    <IosTonedContent row={row} />
  ) : (
    <HStack spacing={12} modifiers={fixed ? [frame({ height: contentHeight(row) })] : undefined}>
      {row.dot ? <Image systemName="circle.fill" size={10} color={row.dot} /> : null}
      <IosPicture row={row} />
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
        tag(row.id),
        card
          ? listRowInsets({ top: 16, bottom: 16, leading: 20, trailing: 20 })
          : listRowInsets({ top: ROW_PAD, bottom: ROW_PAD, leading: 16, trailing: 16 }),
        listRowBackground(row.tone?.background ?? (row.unread ? UNREAD_TINT : colors.white)),
        // No line under the last row of the card.
        ...(last ? [listRowSeparator('hidden', 'bottom')] : []),
      ]}
    >
      {/* A row button: highlights on tap like any list row, and a swipe never
          counts as a tap. While selecting, the list takes the taps. */}
      {row.onPress && !selecting ? <Button onPress={row.onPress}>{content}</Button> : content}
      {selecting ? null : row.trailing ? (
        <SwipeActions.Actions edge="trailing">
          <IosAction action={row.trailing} />
        </SwipeActions.Actions>
      ) : null}
      {!selecting && row.leading ? (
        <SwipeActions.Actions edge="leading">
          <IosAction action={row.leading} />
        </SwipeActions.Actions>
      ) : null}
    </SwipeActions>
  );
}

function AndroidList({
  rows,
  extra,
  selection,
}: {
  rows: SwipeListRow[];
  extra: SwipeListExtra[];
  selection?: SwipeListSelection;
}) {
  const selecting = !!selection?.selecting;
  const picked = new Set(selection?.selected ?? []);
  const toData = (a?: SwipeListAction) => (a ? { label: a.label, icon: a.md, color: a.color } : undefined);
  const data: NativeSwipeRowData[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    lines: r.lines,
    badge: r.badge?.label,
    badgeColor: r.badge?.color,
    avatarUri: r.icon
      ? RNImage.resolveAssetSource(r.icon).uri
      : r.avatar
        ? RNImage.resolveAssetSource(avatarSource(r.avatar)).uri
        : undefined,
    checked: r.checked,
    unread: r.unread,
    tappable: !!r.onPress,
    dotColor: r.dot,
    selecting,
    selected: picked.has(r.id),
    background: r.tone?.background,
    textColor: r.tone?.text,
    buttonLabel: r.button?.label,
    leading: toData(r.leading),
    trailing: toData(r.trailing),
  }));
  const find = (id: string) => rows.find((r) => r.id === id);
  return (
    <View className="overflow-hidden rounded-3xl border border-gray-100 bg-white">
      <CardExtras extra={extra} rowsFollow={rows.length > 0} />
      {rows.length > 0 && SwipeListView ? (
        <ComposeHost matchContents={{ vertical: true }}>
          <SwipeListView
            rowsJson={JSON.stringify(data)}
            onRowPress={(e) => {
              const id = e.nativeEvent.id;
              if (selecting) {
                selection!.onChange(picked.has(id) ? [...picked].filter((x) => x !== id) : [...picked, id]);
              } else {
                find(id)?.onPress?.();
              }
            }}
            onRowLongPress={(e) => selection?.onLongPress?.(e.nativeEvent.id)}
            onRowButton={(e) => find(e.nativeEvent.id)?.button?.onPress()}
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
