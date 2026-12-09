import { router, type Href } from 'expo-router';
import type { BookTab } from '@bankingbook/core';

import { useSharing } from './sharing';

/** Where each tab lives in the app. */
export const TAB_HREF: Record<BookTab, Href & string> = {
  dashboard: '/',
  income: '/budget/income',
  expenses: '/budget/expenses',
  plans: '/budget/plans',
  investments: '/budget/investments',
  yearly: '/budget/year',
};

/**
 * Open a book (null: mine) and go Home: close any sheet or modal over the
 * tabs and land on the first tab. The tab navigator is keyed on the open book
 * ((tabs)/_layout), so both tab stacks start again from their first screen.
 */
export function useOpenBook() {
  const sharing = useSharing();
  return (ownerId: string | null) => {
    if (ownerId === (sharing.activeBook?.ownerId ?? null)) return;
    sharing.switchBook(ownerId);
    goHome();
  };
}

export function goHome() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/');
}
