import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import {
  DEFAULT_QUICK_ACTION_COLOR,
  DEFAULT_QUICK_ACTION_ICON,
  MAX_QUICK_ACTIONS,
  QUICK_ACTION_COLORS,
  QUICK_ACTION_ICONS,
  activePlanOrder,
  isQuickActionIcon,
  quickActionForeground,
} from '@bankingbook/core';

import { Button, Field, Input, Sheet, confirmDelete } from '@/components/ui';
import { CategoryPicker } from '@/components/CategoryPicker';
import { QuickActionGlyph } from '@/components/quick-action-icons';
import { quickActionLabel } from '@/components/QuickActionsCard';
import { useStore, type QuickAction } from '@/lib/store';

/** A draft is the form's working copy: amount stays a string while typing. */
interface Draft {
  id: string;
  kind: 'expense' | 'plan_payoff';
  color: string;
  icon: string;
  description: string;
  amount: string;
  category: string;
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
  };
}

/** Segmented Expense / Plan payoff switch, mirroring ExpenseFormModal's TypeField. */
function KindField({
  value,
  onChange,
}: {
  value: Draft['kind'];
  onChange: (k: Draft['kind']) => void;
}) {
  const options: [Draft['kind'], string][] = [
    ['expense', 'Add expense'],
    ['plan_payoff', 'Pay off plan'],
  ];
  return (
    <View className="flex-row gap-2">
      {options.map(([kind, label]) => (
        <Pressable
          key={kind}
          onPress={() => onChange(kind)}
          className={`flex-1 rounded-lg border px-3 py-2.5 ${
            value === kind ? 'border-brand bg-amber-50' : 'border-gray-200'
          }`}
        >
          <Text
            className={`text-center text-sm ${
              value === kind ? 'font-medium text-amber-700' : 'text-gray-600'
            }`}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function ActionRow({
  action,
  index,
  count,
  onMove,
  onEdit,
  onDelete,
}: {
  action: QuickAction;
  index: number;
  count: number;
  onMove: (index: number, delta: number) => void;
  onEdit: (action: QuickAction) => void;
  onDelete: (action: QuickAction) => void;
}) {
  return (
    <View className="mb-2 flex-row items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-2">
      <View
        style={{ backgroundColor: action.color }}
        className="h-9 w-9 items-center justify-center rounded-xl"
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
      <Pressable
        disabled={index === 0}
        onPress={() => onMove(index, -1)}
        hitSlop={6}
        style={{ opacity: index === 0 ? 0.3 : 1 }}
        accessibilityLabel="Move left"
      >
        <Ionicons name="chevron-back" size={18} color="#6b7280" />
      </Pressable>
      <Pressable
        disabled={index === count - 1}
        onPress={() => onMove(index, 1)}
        hitSlop={6}
        style={{ opacity: index === count - 1 ? 0.3 : 1 }}
        accessibilityLabel="Move right"
      >
        <Ionicons name="chevron-forward" size={18} color="#6b7280" />
      </Pressable>
      <Pressable onPress={() => onEdit(action)} hitSlop={6} accessibilityLabel="Edit">
        <Ionicons name="pencil" size={16} color="#6b7280" />
      </Pressable>
      <Pressable onPress={() => onDelete(action)} hitSlop={6} accessibilityLabel="Delete">
        <Ionicons name="trash-outline" size={16} color="#ef4444" />
      </Pressable>
    </View>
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

  const actions = store.quickActions;
  const nextPlan = activePlanOrder(store.plans, store.monthKey)[0] ?? null;

  const move = (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= actions.length) return;
    const next = [...actions];
    [next[index], next[to]] = [next[to]!, next[index]!];
    store.setQuickActions(next);
  };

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
          <KindField value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} />
        </Field>

        {draft.kind === 'expense' ? (
          <>
            <Field label="Description">
              <Input
                value={draft.description}
                onChangeText={(v) => setDraft({ ...draft, description: v })}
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
          <View className="mb-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <Text className="text-xs text-gray-600">
              Applies this month’s remaining spendable to the next plan due, capped at
              what it still owes.
              {nextPlan
                ? ` Right now that’s ${nextPlan.name}.`
                : ' You have no plans with an outstanding balance yet.'}
            </Text>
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
          <View className="flex-row flex-wrap gap-2">
            {QUICK_ACTION_ICONS.map((key) => (
              <Pressable
                key={key}
                onPress={() => setDraft({ ...draft, icon: key })}
                accessibilityLabel={key}
                className={`h-10 w-10 items-center justify-center rounded-lg border ${
                  draft.icon === key ? 'border-brand bg-amber-50' : 'border-gray-200'
                }`}
              >
                <QuickActionGlyph
                  icon={key}
                  color={draft.icon === key ? '#b45309' : '#6b7280'}
                  size={18}
                />
              </Pressable>
            ))}
          </View>
        </Field>

        <Field label="…or use an emoji">
          <Input
            value={isQuickActionIcon(draft.icon) ? '' : draft.icon}
            onChangeText={(v) =>
              setDraft({ ...draft, icon: v.trim() || DEFAULT_QUICK_ACTION_ICON })
            }
            maxLength={4}
            placeholder="☕"
          />
        </Field>

        <View className="mb-4 flex-row items-center gap-2">
          <Text className="text-xs text-gray-500">Preview</Text>
          <View
            style={{ backgroundColor: draft.color }}
            className="h-12 w-12 items-center justify-center rounded-2xl"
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
    <Sheet visible={visible} onClose={onClose} title="Quick Actions">
      {actions.length === 0 ? (
        <Text className="py-6 text-center text-sm text-gray-400">
          No quick actions yet.
        </Text>
      ) : (
        <ScrollView style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled">
          {actions.map((a, i) => (
            <ActionRow
              key={a.id}
              action={a}
              index={i}
              count={actions.length}
              onMove={move}
              onEdit={(x) => setDraft(toDraft(x))}
              onDelete={remove}
            />
          ))}
        </ScrollView>
      )}

      <View className="mt-2 gap-2">
        {actions.length >= MAX_QUICK_ACTIONS ? (
          <Text className="text-center text-xs text-gray-400">
            Maximum of {MAX_QUICK_ACTIONS} actions.
          </Text>
        ) : (
          <Button title="Add Action" onPress={() => setDraft(newDraft())} />
        )}
        <Button title="Done" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}
