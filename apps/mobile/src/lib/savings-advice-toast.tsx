/**
 * Announces a new savings plan recommendation with a toast: "View Adjustment"
 * opens Notifications (where it can be applied), its ✕ dismisses it. It fades
 * after a few seconds either way.
 */

import { useEffect, useRef } from 'react';
import { router } from 'expo-router';

import { useToast } from '@/components/Toast';
import { useStore } from '@/lib/store';

export function SavingsAdviceToast() {
  const { loading, savingsAdvice, savingsAdviceDismissed, savingsAdviceScope, dismissSavingsAdvice } =
    useStore();
  const { showToast } = useToast();
  // Once per scope (month, goal, month rate) per launch — neither a store
  // re-render nor the plan flipping variants re-pops it; changing the goal does.
  const shown = useRef<string | null>(null);
  // The latest dismiss, so the toast's buttons never act on a stale advice key.
  const dismissRef = useRef(dismissSavingsAdvice);
  useEffect(() => {
    dismissRef.current = dismissSavingsAdvice;
  }, [dismissSavingsAdvice]);

  const key = savingsAdvice ? savingsAdviceScope : null;
  useEffect(() => {
    if (loading || !savingsAdvice || savingsAdviceDismissed) return;
    if (shown.current === savingsAdviceScope) return;
    shown.current = savingsAdviceScope;
    showToast({
      // Title only; the details are in Notifications. Viewing or ✕ both count
      // as seen. If it just times out, it stays unseen and can show again.
      title: savingsAdvice.title,
      action: {
        label: 'View Adjustment',
        onPress: () => {
          dismissRef.current();
          router.push('/notifications');
        },
      },
      onClose: () => dismissRef.current(),
    });
    // Keyed on the recommendation, not the advice object's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, key, savingsAdviceDismissed, showToast]);

  return null;
}
