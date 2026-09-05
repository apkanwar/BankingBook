import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  MAX_QUICK_ACTIONS,
  activePlanOrder,
  planAsOf,
  quickActionForeground,
  round2,
} from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { Card } from '@/components/ui';
import { QuickActionGlyph } from '@/components/quick-action-icons';
import { QuickActionsSheet } from '@/components/QuickActionsSheet';
import { defaultEntryDate } from '@/lib/dates';
import { useStore, type QuickAction } from '@/lib/store';

/** How long the "Undo" affordance stays on screen after firing an action. */
const UNDO_MS = 6000;

/** Tiles per row. 7 actions + the edit tile = 8, so the card is always two rows
 *  of four. `flex-wrap` can't express this — it packs as many as fit, which is
 *  five on a 440pt Pro Max — so the items are chunked into explicit rows. */
const COLUMNS = 4;

/** A tile is a quarter of the row, capped so it never grows past 64pt on a wide
 *  phone and shrinks to fit rather than overflowing on a 320pt one. */
const TILE_SIZE = { flex: 1, maxWidth: 64, aspectRatio: 1 } as const;

export function quickActionLabel(a: QuickAction): string {
  return a.kind === 'expense' ? a.description : 'Pay off next plan';
}

/** What a fired action needs to reverse itself. */
interface Fired {
  message: string;
  undo: () => void;
}

export function QuickActionsCard({ spendableLeft }: { spendableLeft: number }) {
  const store = useStore();
  const [editing, setEditing] = useState(false);
  const [fired, setFired] = useState<Fired | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const flash = (f: Fired) => {
    if (timer.current) clearTimeout(timer.current);
    setFired(f);
    timer.current = setTimeout(() => setFired(null), UNDO_MS);
  };

  const dismiss = () => {
    if (timer.current) clearTimeout(timer.current);
    setFired(null);
  };

  // The plan a payoff action would land on right now, and what's left on it.
  const nextPlan = activePlanOrder(store.plans, store.monthKey)[0] ?? null;
  const planTotalsAsOf = nextPlan ? planAsOf(nextPlan, store.monthKey) : null;
  const outstanding = planTotalsAsOf
    ? round2(planTotalsAsOf.totalCost - planTotalsAsOf.paidUpTo)
    : 0;
  const payoffAmount = round2(Math.min(spendableLeft, outstanding));
  const payoffBlocked = !nextPlan
    ? 'No plan to pay off yet'
    : spendableLeft <= 0
      ? 'Nothing left to spend this month'
      : outstanding <= 0
        ? `${nextPlan.name} is already paid off`
        : null;

  const fire = (a: QuickAction) => {
    if (a.kind === 'expense') {
      const date = defaultEntryDate(store.monthKey);
      store.addCategory(a.category);
      store.addDescription(a.description);
      const id = store.addExpense({
        type: 'one_time',
        date,
        amount: a.amount,
        category: a.category,
        description: a.description,
      });
      flash({
        message: `Added “${a.description}” ${formatCAD(a.amount)}`,
        undo: () =>
          store.deleteExpense({
            id,
            date,
            category: a.category,
            description: a.description,
            amount: a.amount,
            type: 'one_time',
          }),
      });
      return;
    }
    if (!nextPlan || payoffAmount <= 0) return;
    const planId = nextPlan.id;
    const planName = nextPlan.name;
    const id = store.addPlanPayment(planId, {
      date: defaultEntryDate(store.monthKey),
      amount: payoffAmount,
    });
    flash({
      message: `Paid ${formatCAD(payoffAmount)} to ${planName}`,
      undo: () => store.deletePlanPayment(planId, id),
    });
  };

  // The tiles in render order, with `null` standing in for the edit button, then
  // chunked into rows of COLUMNS.
  const items: (QuickAction | null)[] = [
    ...store.quickActions.slice(0, MAX_QUICK_ACTIONS),
    null,
  ];
  const rows: (QuickAction | null)[][] = [];
  for (let i = 0; i < items.length; i += COLUMNS) {
    rows.push(items.slice(i, i + COLUMNS));
  }

  return (
    <>
      <Card title="Quick Actions">
        {fired ? (
          <View className="mb-3 flex-row items-center gap-2">
            <Text className="flex-1 text-xs text-gray-500" numberOfLines={1}>
              {fired.message}
            </Text>
            <Pressable
              onPress={() => {
                fired.undo();
                dismiss();
              }}
              hitSlop={8}
            >
              <Text className="text-xs font-semibold text-amber-600">Undo</Text>
            </Pressable>
          </View>
        ) : store.quickActions.length === 0 ? (
          <Text className="mb-3 text-xs text-gray-400">
            Log a repeat expense in one tap.
          </Text>
        ) : null}

        <View className="gap-3">
          {rows.map((row, r) => (
            <View key={r} className="flex-row gap-3">
              {row.map((item) => {
                // `null` is the edit tile, always last — it shares the row's
                // sizing so it lines up with the action tiles above it.
                if (item === null) {
                  return (
                    <Pressable
                      key="edit"
                      onPress={() => setEditing(true)}
                      accessibilityLabel="Edit quick actions"
                      accessibilityRole="button"
                      style={TILE_SIZE}
                      className="items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 active:opacity-70"
                    >
                      <Ionicons name="pencil" size={20} color="#9ca3af" />
                    </Pressable>
                  );
                }
                const blocked = item.kind === 'plan_payoff' ? payoffBlocked : null;
                const label =
                  item.kind === 'plan_payoff' && !blocked && nextPlan
                    ? `Pay ${formatCAD(payoffAmount)} to ${nextPlan.name}`
                    : (blocked ?? quickActionLabel(item));
                return (
                  <Pressable
                    key={item.id}
                    disabled={blocked !== null}
                    onPress={() => fire(item)}
                    accessibilityLabel={label}
                    accessibilityRole="button"
                    style={{
                      ...TILE_SIZE,
                      backgroundColor: item.color,
                      opacity: blocked ? 0.4 : 1,
                    }}
                    className="items-center justify-center rounded-2xl active:opacity-70"
                  >
                    <QuickActionGlyph
                      icon={item.icon}
                      color={quickActionForeground(item.color)}
                    />
                  </Pressable>
                );
              })}
              {/* Keep a short last row's tiles at their real size instead of
                  letting flex stretch them across the full width. */}
              {Array.from({ length: COLUMNS - row.length }, (_, i) => (
                <View key={`pad-${i}`} style={TILE_SIZE} />
              ))}
            </View>
          ))}
        </View>
      </Card>
      <QuickActionsSheet visible={editing} onClose={() => setEditing(false)} />
    </>
  );
}
