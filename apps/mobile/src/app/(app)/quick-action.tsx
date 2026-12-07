/**
 * Target of a home-screen shortcut (long-press the app icon). Fires the quick
 * action named by `?id=`, shows the toast so the write is undoable, and drops
 * the user on Home. Renders nothing — it's a transparent modal purely so the
 * navigator has somewhere to land while the store hydrates.
 */

import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { monthSummary } from '@bankingbook/core';

import { useToast } from '@/components/Toast';
import { runQuickAction } from '@/lib/quick-action-run';
import { useSharing } from '@/lib/sharing';
import { useStore } from '@/lib/store';

export default function QuickActionRunner() {
  const store = useStore();
  const { showToast } = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // A cold start renders this before the store arrives, so the effect runs again
  // once loading flips. Without the guard that would log the expense twice.
  const firedRef = useRef(false);
  // Shortcuts log to my own book: leave a shared one first (the store reloads
  // and stays `loading` until mine is back, then the effect below fires).
  const { readOnly: viewingShared, switchBook } = useSharing();
  useEffect(() => {
    if (viewingShared) switchBook(null);
  }, [viewingShared, switchBook]);

  useEffect(() => {
    if (store.loading || store.readOnly || firedRef.current) return;
    firedRef.current = true;

    const action = store.quickActions.find((a) => a.id === id);
    if (action) {
      // Same "left to spend" the dashboard shows, so a payoff from the home
      // screen moves exactly what a payoff from the card would.
      const income = store.monthIncomes.reduce((s, i) => s + i.amount, 0);
      const expenses = store.monthExpenseRows.reduce((s, e) => s + e.amount, 0);
      const percent = store.savingsPercentForMonth;
      const { spendableLeft } = monthSummary({
        income,
        expenses,
        explicitSavings: (income * percent) / 100,
        savingsPercent: percent,
        investments: store.investmentsFor(store.monthKey),
      });
      const fired = runQuickAction(store, action, spendableLeft);
      if (fired) showToast(fired);
    }
    router.replace('/');
  }, [store, id, showToast]);

  return <View />;
}
