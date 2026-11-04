/**
 * Announces a new savings plan recommendation with a toast: tapping it opens
 * Notifications (where it can be applied), its ✕ hides it on this device until
 * the recommendation changes. It fades after a few seconds either way.
 */

import { useEffect, useRef } from 'react';
import { router } from 'expo-router';

import { useToast } from '@/components/Toast';
import { useStore } from '@/lib/store';

export function SavingsAdviceToast() {
  const { loading, savingsAdvice, savingsAdviceDismissed, dismissSavingsAdvice } = useStore();
  const { showToast } = useToast();
  // Once per recommendation per launch — a store re-render must not re-pop it.
  const shown = useRef<string | null>(null);
  // The latest dismiss, so the toast's buttons never act on a stale advice key.
  const dismissRef = useRef(dismissSavingsAdvice);
  useEffect(() => {
    dismissRef.current = dismissSavingsAdvice;
  }, [dismissSavingsAdvice]);

  const key = savingsAdvice ? savingsAdvice.key : null;
  useEffect(() => {
    if (loading || !savingsAdvice || savingsAdviceDismissed) return;
    if (shown.current === savingsAdvice.key) return;
    shown.current = savingsAdvice.key;
    showToast({
      title: savingsAdvice.title,
      message: savingsAdvice.body,
      // Tap to review it in Notifications; ✕ to dismiss. Either counts as
      // seen. If it just times out, it stays unseen and can show again.
      onPress: () => {
        dismissRef.current();
        router.push('/notifications');
      },
      onClose: () => dismissRef.current(),
    });
    // Keyed on the recommendation, not the advice object's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, key, savingsAdviceDismissed, showToast]);

  return null;
}
