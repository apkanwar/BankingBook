import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MAX_QUICK_ACTIONS, quickActionForeground } from '@bankingbook/core';
import { colors, formatCAD } from '@bankingbook/ui';

import { Card } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { QuickActionGlyph } from '@/components/quick-action-icons';
import { QuickActionsSheet } from '@/components/QuickActionsSheet';
import { payoffTarget, quickActionLabel, runQuickAction } from '@/lib/quick-action-run';
import { useStore, type QuickAction } from '@/lib/store';


/** Tiles per row. 4 actions + the edit tile = 5, one clean row with no trailing
 *  gap. `flex-wrap` can't express a column cap — it packs as many as fit, which
 *  varies by device — so the items are chunked into explicit rows. */
const COLUMNS = 5;

/** A tile is a fifth of the row, capped so it never grows past 64pt on a wide
 *  phone and shrinks to fit rather than overflowing on a 320pt one. */
const TILE_SIZE = { flex: 1, maxWidth: 64, aspectRatio: 1 } as const;

export function QuickActionsCard({ spendableLeft }: { spendableLeft: number }) {
  const store = useStore();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);


  const fire = (a: QuickAction) => {
    const fired = runQuickAction(store, a, spendableLeft);
    if (fired) showToast(fired);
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
        {store.quickActions.length === 0 ? (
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
                      className="items-center justify-center rounded-full border-2 border-dashed border-gray-200 active:opacity-70"
                    >
                      <Ionicons name="pencil" size={20} color={colors.gray[400]} />
                    </Pressable>
                  );
                }
                // What a payoff action would pay right now, and to which plans;
                // each tile has its own Auto-Plan setting.
                const payoff =
                  item.kind === 'plan_payoff' ? payoffTarget(store, spendableLeft, item) : null;
                const blocked = payoff?.blocked ?? null;
                const label =
                  payoff && !blocked
                    ? `Pay ${formatCAD(payoff.total)} to ${payoff.names}`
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
                    className="items-center justify-center rounded-full active:opacity-70"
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
