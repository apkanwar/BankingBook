import { router, type Href } from 'expo-router';
import { firstVisibleTab, tabForPath, type BookTab } from '@bankingbook/core';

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

/** Open a book on a tab it shares (the current screen may be hidden in it). */
export function useOpenBook() {
  const sharing = useSharing();
  return (ownerId: string | null, from?: string) => {
    if (ownerId === (sharing.activeBook?.ownerId ?? null)) return;
    sharing.switchBook(ownerId);
    const book = sharing.books.find((b) => b.ownerId === ownerId);
    const tab = from ? tabForPath(from) : null;
    if (book && (!tab || !book.tabs.includes(tab))) {
      router.navigate(TAB_HREF[firstVisibleTab(book.tabs)], { withAnchor: true });
    }
  };
}
