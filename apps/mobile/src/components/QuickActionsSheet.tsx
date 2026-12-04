import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import {
  DEFAULT_QUICK_ACTION_COLOR,
  DEFAULT_QUICK_ACTION_ICON,
  MAX_QUICK_ACTIONS,
  QUICK_ACTION_COLORS,
  QUICK_ACTION_EMOJI,
  QUICK_ACTION_ICONS,
  planPayoffAllocation,
  isEmojiIcon,
  quickActionForeground,
} from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Button, Field, Input, Sheet, confirmDelete } from '@/components/ui';
import { CategoryPicker } from '@/components/CategoryPicker';
import { DescriptionPicker } from '@/components/DescriptionPicker';
import { QuickActionGlyph } from '@/components/quick-action-icons';
import { quickActionLabel } from '@/lib/quick-action-run';
import { useStore, type QuickAction } from '@/lib/store';

/** Both pickers lay out in fixed rows of six so the last row is never ragged;
 *  core keeps the icon and emoji counts multiples of this. */
const PICKER_COLUMNS = 6;

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const ICON_ROWS = chunk(QUICK_ACTION_ICONS, PICKER_COLUMNS);
const EMOJI_ROWS = chunk(QUICK_ACTION_EMOJI, PICKER_COLUMNS);

/** Picker cells size off the row so six always fit, whatever the screen width. */
const CELL = { flex: 1, aspectRatio: 1 } as const;

/** A draft is the form's working copy: amount stays a string while typing. */
interface Draft {
  id: string;
  kind: 'expense' | 'plan_payoff';
  color: string;
  icon: string;
  description: string;
  amount: string;
  category: string;
  /** plan_payoff: also pay Auto-Plan trips early. */
  includeAutoPlans: boolean;
}

function toDraft(a: QuickAction): Draft {
  // Read the optional fields off an explicit narrow rather than `a.kind === …`
  // inline further down: the React Compiler hoists optional reads into memo
  // blocks and evaluates them eagerly.
  const isExpense = a.kind === 'expense';
  return {
    id: a.id,
    kind: a.kind,
    color: a.color,
    icon: a.icon,
    description: isExpense ? a.description : '',
    amount: isExpense ? String(a.amount) : '',
    category: isExpense ? a.category : '',
    includeAutoPlans: !isExpense && !!a.includeAutoPlans,
  };
}

function newDraft(): Draft {
  return {
    id: Crypto.randomUUID(),
    kind: 'expense',
    color: DEFAULT_QUICK_ACTION_COLOR,
    icon: DEFAULT_QUICK_ACTION_ICON,
    description: '',
    amount: '',
    category: '',
    includeAutoPlans: false,
  };
}

const KIND_OPTIONS: [Draft['kind'], string][] = [
  ['expense', 'Add Expense'],
  ['plan_payoff', 'Pay Off Plan'],
];

/** Tap-to-open select, mirroring ExpenseFormModal's PlanSelect. */
function KindSelect({
  value,
  onChange,
}: {
  value: Draft['kind'];
  onChange: (k: Draft['kind']) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = KIND_OPTIONS.find(([kind]) => kind === value);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        className="flex-row items-center justify-between rounded-full border border-gray-200 px-4 py-2.5"
      >
        <Text className="text-base text-gray-900">{selected ? selected[1] : 'Select'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.gray[400]} />
      </Pressable>
      {open ? (
        <View className="mt-1 overflow-hidden rounded-lg border border-gray-200">
          {KIND_OPTIONS.map(([kind, label]) => {
            const sel = kind === value;
            return (
              <Pressable
                key={kind}
                onPress={() => {
                  onChange(kind);
                  setOpen(false);
                }}
                className={`flex-row items-center justify-between border-b border-gray-100 px-3 py-2.5 active:bg-gray-50 ${
                  sel ? 'bg-brand-50' : ''
                }`}
              >
                <Text className="text-sm text-gray-800">{label}</Text>
                {sel ? <Ionicons name="checkmark" size={16} color={colors.brand.DEFAULT} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Row geometry, needed because the drag maths converts a finger offset into a
 *  number of positions moved. Keep in sync with the row's style below. */
const ROW_H = 52;
const ROW_GAP = 8;
const ROW_STEP = ROW_H + ROW_GAP;

/** The shared drag state a row needs; the list owns it so rows can react to
 *  each other's drags. */
interface DragApi {
  dragIndex: number | null;
  targetIndex: number | null;
  begin: (index: number) => void;
  moveTo: (index: number, dy: number) => void;
  end: () => void;
}

function ActionRow({
  action,
  index,
  drag,
  onEdit,
  onDelete,
}: {
  action: QuickAction;
  index: number;
  drag: DragApi;
  onEdit: (action: QuickAction) => void;
  onDelete: (action: QuickAction) => void;
}) {
  // Animated.Value must be created once; a lazy initializer rather than a ref
  // because the React Compiler doesn't re-read `.current` during render.
  const [pan] = useState(() => new Animated.Value(0));
  const { dragIndex, targetIndex, begin, moveTo, end } = drag;

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Claiming on touch-down (not on move) stops the sheet's ScrollView
        // from stealing the vertical gesture once the finger travels.
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          pan.setValue(0);
          begin(index);
        },
        onPanResponderMove: (_, gesture) => {
          pan.setValue(gesture.dy);
          moveTo(index, gesture.dy);
        },
        onPanResponderRelease: () => {
          pan.setValue(0);
          end();
        },
        onPanResponderTerminate: () => {
          pan.setValue(0);
          end();
        },
      }),
    [pan, begin, moveTo, end, index],
  );

  const isDragging = dragIndex === index;
  // Rows between the drag's origin and its target slide one slot to open the gap.
  let shift = 0;
  if (dragIndex !== null && targetIndex !== null && !isDragging) {
    if (dragIndex < targetIndex && index > dragIndex && index <= targetIndex) {
      shift = -ROW_STEP;
    } else if (dragIndex > targetIndex && index >= targetIndex && index < dragIndex) {
      shift = ROW_STEP;
    }
  }

  return (
    <Animated.View
      style={{
        height: ROW_H,
        marginBottom: ROW_GAP,
        transform: [{ translateY: isDragging ? pan : shift }],
        zIndex: isDragging ? 10 : 0,
        elevation: isDragging ? 6 : 0,
      }}
    >
      {/* The row body opens the editor — no pencil. The handle and the delete
          button are nested responders, so they don't also trigger the row. */}
      <Pressable
        onPress={() => onEdit(action)}
        accessibilityLabel={`Edit ${quickActionLabel(action)}`}
        accessibilityRole="button"
        className={`h-full flex-row items-center gap-2 rounded-xl border bg-gray-50 px-2 active:bg-gray-100 ${
          isDragging ? 'border-brand' : 'border-gray-200'
        }`}
      >
        <View
          {...responder.panHandlers}
          hitSlop={6}
          accessibilityLabel={`Reorder ${quickActionLabel(action)}`}
        >
          <Ionicons name="reorder-three" size={20} color={colors.gray[900]} />
        </View>
        <View
          style={{ backgroundColor: action.color }}
          className="h-9 w-9 items-center justify-center rounded-full"
        >
          <QuickActionGlyph
            icon={action.icon}
            color={quickActionForeground(action.color)}
            size={18}
          />
        </View>
        <Text className="flex-1 text-sm text-gray-800" numberOfLines={1}>
          {quickActionLabel(action)}
        </Text>
        <Pressable onPress={() => onDelete(action)} hitSlop={6} accessibilityLabel="Delete">
          <Ionicons name="trash-outline" size={16} color={colors.negative} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

export function QuickActionsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const store = useStore();
  const [draft, setDraft] = useState<Draft | null>(null);
  // The emoji grid is long, so it stays collapsed unless this action already
  // uses an emoji — in which case hiding the current choice would be confusing.
  const [emojiOpen, setEmojiOpen] = useState(false);

  const openDraft = (d: Draft) => {
    setDraft(d);
    setEmojiOpen(isEmojiIcon(d.icon));
  };

  const actions = store.quickActions;
  // The first plan that still owes something — where a payoff would start.
  const nextPlanFor = (includeAutoPlans: boolean) =>
    planPayoffAllocation(store.plans, store.monthKey, Infinity, { includeAutoPlans })
      .shares[0]?.plan ?? null;

  // Drag-to-reorder. The live indices are mirrored into refs so the callbacks
  // below can stay identity-stable — a PanResponder rebuilt mid-gesture drops
  // the drag — while still committing the latest values on release.
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const targetRef = useRef<number | null>(null);
  // Synced in an effect, not assigned in the render body — the React Compiler
  // lint forbids ref writes during render — so the stable callbacks below can
  // still read the current list when the gesture ends.
  const latest = useRef({ actions, setQuickActions: store.setQuickActions });
  useEffect(() => {
    latest.current = { actions, setQuickActions: store.setQuickActions };
  });

  const begin = useCallback((index: number) => {
    dragRef.current = index;
    targetRef.current = index;
    setDragIndex(index);
    setTargetIndex(index);
  }, []);

  const moveTo = useCallback((index: number, dy: number) => {
    const last = latest.current.actions.length - 1;
    const next = Math.max(0, Math.min(last, index + Math.round(dy / ROW_STEP)));
    if (next === targetRef.current) return;
    targetRef.current = next;
    setTargetIndex(next);
  }, []);

  const end = useCallback(() => {
    const from = dragRef.current;
    const to = targetRef.current;
    dragRef.current = null;
    targetRef.current = null;
    setDragIndex(null);
    setTargetIndex(null);
    if (from === null || to === null || from === to) return;
    const next = [...latest.current.actions];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    latest.current.setQuickActions(next);
  }, []);

  const drag = useMemo<DragApi>(
    () => ({ dragIndex, targetIndex, begin, moveTo, end }),
    [dragIndex, targetIndex, begin, moveTo, end],
  );

  const remove = async (a: QuickAction) => {
    if (await confirmDelete(`Remove “${quickActionLabel(a)}” from the dashboard?`)) {
      store.setQuickActions(actions.filter((x) => x.id !== a.id));
    }
  };

  const save = () => {
    if (!draft) return;
    let saved: QuickAction;
    if (draft.kind === 'expense') {
      const amount = parseFloat(draft.amount);
      if (!amount || amount <= 0) return;
      if (!draft.description.trim() || !draft.category.trim()) return;
      store.addCategory(draft.category.trim());
      store.addDescription(draft.description.trim());
      saved = {
        id: draft.id,
        kind: 'expense',
        color: draft.color,
        icon: draft.icon,
        description: draft.description.trim(),
        amount,
        category: draft.category.trim(),
      };
    } else {
      saved = {
        id: draft.id,
        kind: 'plan_payoff',
        color: draft.color,
        icon: draft.icon,
        ...(draft.includeAutoPlans ? { includeAutoPlans: true } : {}),
      };
    }
    const exists = actions.some((a) => a.id === saved.id);
    store.setQuickActions(
      exists ? actions.map((a) => (a.id === saved.id ? saved : a)) : [...actions, saved],
    );
    setDraft(null);
  };

  if (draft) {
    const editing = actions.some((a) => a.id === draft.id);
    return (
      <Sheet
        visible={visible}
        onClose={() => setDraft(null)}
        title={editing ? 'Edit Action' : 'New Action'}
      >
        <Field label="Action">
          <KindSelect value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} />
        </Field>

        {draft.kind === 'expense' ? (
          <>
            <Field label="Description">
              <DescriptionPicker
                value={draft.description}
                onChange={(v) => setDraft({ ...draft, description: v })}
                placeholder="Coffee"
              />
            </Field>
            <Field label="Amount">
              <Input
                value={draft.amount}
                onChangeText={(v) => setDraft({ ...draft, amount: v })}
                keyboardType="decimal-pad"
                placeholder="5.50"
              />
            </Field>
            <Field label="Category">
              <CategoryPicker
                value={draft.category}
                onChange={(v) => setDraft({ ...draft, category: v })}
              />
            </Field>
          </>
        ) : (
          <View className="mb-3 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <Text className="text-xs text-gray-600">
              Applies this month’s remaining spendable to your plans, next due first:
              each gets up to what it still owes, and anything left over moves on to the
              next.
              {(() => {
                const next = nextPlanFor(draft.includeAutoPlans);
                return next
                  ? ` Right now it starts with ${next.name}.`
                  : " There's nothing for it to pay right now.";
              })()}
            </Text>
            <Pressable
              onPress={() => setDraft({ ...draft, includeAutoPlans: !draft.includeAutoPlans })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: draft.includeAutoPlans }}
              className="flex-row items-start gap-2"
            >
              <Ionicons
                name={draft.includeAutoPlans ? 'checkbox' : 'square-outline'}
                size={20}
                color={draft.includeAutoPlans ? colors.brand.DEFAULT : colors.gray[400]}
              />
              <View className="flex-1">
                <Text className="text-xs font-medium text-gray-900">Include Auto-Plan trips</Text>
                <Text className="text-xs text-gray-600">
                  Pays them early: the months after this one are paid now, and Auto-Plan
                  re-spreads what’s left. Off, Auto-Plan trips are skipped since their payments
                  are already scheduled.
                </Text>
              </View>
            </Pressable>
          </View>
        )}

        <Field label="Color">
          <View className="flex-row flex-wrap gap-2">
            {QUICK_ACTION_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setDraft({ ...draft, color: c })}
                accessibilityLabel={`Use color ${c}`}
                style={{ backgroundColor: c }}
                className={`h-9 w-9 rounded-full ${
                  draft.color === c ? 'border-2 border-gray-900' : ''
                }`}
              />
            ))}
          </View>
        </Field>

        <Field label="Icon">
          <View className="gap-2">
            {ICON_ROWS.map((row, r) => (
              <View key={r} className="flex-row gap-2">
                {row.map((key) => (
                  <Pressable
                    key={key}
                    onPress={() => setDraft({ ...draft, icon: key })}
                    accessibilityLabel={key}
                    style={CELL}
                    className={`items-center justify-center rounded-full border ${
                      draft.icon === key ? 'border-brand bg-brand-50' : 'border-gray-200'
                    }`}
                  >
                    <QuickActionGlyph
                      icon={key}
                      color={draft.icon === key ? colors.brand.DEFAULT : colors.gray[500]}
                      size={18}
                    />
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </Field>

        {/* A picker, not a text field: RN can't force the emoji keyboard open, so
            typing could never guarantee the glyph is exactly one emoji. Six rows
            is a lot of sheet, so it's collapsed until asked for. */}
        <View className="mb-3">
          <Pressable
            onPress={() => setEmojiOpen((o) => !o)}
            accessibilityRole="button"
            className="flex-row items-center justify-between py-1"
          >
            <Text className="text-xs font-medium text-gray-500">…or use an emoji</Text>
            <Ionicons
              name={emojiOpen ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.gray[400]}
            />
          </Pressable>
          {emojiOpen ? (
            <View className="mt-1 gap-2">
              {EMOJI_ROWS.map((row, r) => (
                <View key={r} className="flex-row gap-2">
                  {row.map((emoji) => (
                    <Pressable
                      key={emoji}
                      onPress={() => setDraft({ ...draft, icon: emoji })}
                      accessibilityLabel={emoji}
                      style={CELL}
                      className={`items-center justify-center rounded-full border ${
                        draft.icon === emoji ? 'border-brand bg-brand-50' : 'border-gray-200'
                      }`}
                    >
                      <Text className="text-lg">{emoji}</Text>
                    </Pressable>
                  ))}
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View className="mb-4 flex-row items-center gap-2">
          <Text className="text-xs text-gray-500">Preview</Text>
          <View
            style={{ backgroundColor: draft.color }}
            className="h-12 w-12 items-center justify-center rounded-full"
          >
            <QuickActionGlyph
              icon={draft.icon}
              color={quickActionForeground(draft.color)}
              size={22}
            />
          </View>
        </View>

        <View className="mt-2 gap-2">
          <Button title="Save" onPress={save} />
          <Button title="Cancel" variant="secondary" onPress={() => setDraft(null)} />
        </View>
      </Sheet>
    );
  }

  return (
    // Not scrollable: at most 4 rows always fit, and a ScrollView would win the
    // vertical pan over the rows' drag handles, making reordering impossible.
    <Sheet visible={visible} onClose={onClose} title="Quick Actions" scrollable={false}>
      {actions.length === 0 ? (
        <Text className="py-6 text-center text-sm text-gray-400">
          No quick actions yet.
        </Text>
      ) : (
        // Plain View, not a ScrollView: Sheet already wraps its children in one,
        // and nesting two vertical scrollers fights for the gesture so the list
        // couldn't be scrolled to the bottom.
        <View>
          {actions.map((a, i) => (
            <ActionRow
              key={a.id}
              action={a}
              index={i}
              drag={drag}
              onEdit={(x) => openDraft(toDraft(x))}
              onDelete={remove}
            />
          ))}
        </View>
      )}

      <View className="mt-2 gap-2">
        {actions.length >= MAX_QUICK_ACTIONS ? (
          <Text className="text-center text-xs text-gray-400">
            Maximum of {MAX_QUICK_ACTIONS} actions.
          </Text>
        ) : (
          <Button title="Add Action" onPress={() => openDraft(newDraft())} />
        )}
        <Button title="Done" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}
