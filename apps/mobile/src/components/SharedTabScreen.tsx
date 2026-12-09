import { toShareTabs } from '@bankingbook/core';

import { PlansScreen } from '@/app/(app)/(tabs)/budget/plans';
import { ExpensesScreen } from '@/app/(app)/(tabs)/budget/expenses';
import { InvestmentsScreen } from '@/app/(app)/(tabs)/budget/investments';
import { useSharing } from '@/lib/sharing';

/** The parts of the open shared book, one bottom tab each, in this order. */
export function useSharedTabs() {
  const { activeBook } = useSharing();
  return activeBook ? toShareTabs(activeBook.tabs) : [];
}

/**
 * A shared book's bottom tab `slot` (0-2): Payment Plans, Expenses and
 * Investments, whichever are shared, in that order ((tabs)/_layout labels
 * them). Plans is always first when shared, so its plans open in Home's stack.
 */
export function SharedTabScreen({ slot }: { slot: number }) {
  const tabs = useSharedTabs();
  const tab = tabs[slot] ?? tabs[0];
  if (tab === 'plans') return <PlansScreen root />;
  if (tab === 'expenses') return <ExpensesScreen root />;
  return <InvestmentsScreen root />;
}
