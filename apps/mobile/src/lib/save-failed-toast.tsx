/**
 * Says so when a change couldn't be saved (offline, usually). It stays up until
 * it's closed or the book reloads, which puts back what's really saved.
 */

import { useEffect, useRef } from 'react';

import { useToast } from '@/components/Toast';
import { useInvestments } from '@/lib/investments';
import { useStore } from '@/lib/store';
import { onSaveFailed } from '@/lib/supabase/db';

export function SaveFailedToast() {
  const { refresh } = useStore();
  const { refresh: refreshInvestments } = useInvestments();
  const { showToast } = useToast();
  // Offline, every change fails: one message, not one each.
  const showing = useRef(false);

  useEffect(() => {
    const warn = () => {
      if (showing.current) return;
      showing.current = true;
      showToast({
        title: "Your Last Change Wasn't Saved",
        message: 'Check your connection, then reload and make it again.',
        sticky: true,
        action: {
          label: 'Reload',
          onPress: () => {
            void Promise.all([refresh(), refreshInvestments()]).then(([loaded]) => {
              // Still offline: the unsaved change is still on screen.
              if (!loaded) warn();
            });
          },
        },
        onClose: () => {},
        onHide: () => {
          showing.current = false;
        },
      });
    };
    return onSaveFailed(warn);
  }, [refresh, refreshInvestments, showToast]);

  return null;
}
