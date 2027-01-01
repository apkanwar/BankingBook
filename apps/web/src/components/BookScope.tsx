"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { firstVisibleTab, tabForPath, type BookTab } from "@bankingbook/core";
import { BudgetProvider } from "@/lib/store";
import { InvestmentsProvider } from "@/lib/investments";
import { useSharing } from "@/lib/sharing";
import { LoadGate } from "./LoadGate";
import { SaveFailedNotice } from "./SaveFailedNotice";

/** Where each tab lives on the web. */
export const TAB_HREF: Record<BookTab, string> = {
  dashboard: "/dashboard",
  income: "/income",
  expenses: "/expenses",
  plans: "/plans",
  investments: "/investments",
  yearly: "/yearly",
};

/**
 * Mounts the budget for the open book. Keyed on the owner, so switching books
 * starts a fresh load instead of mixing two people's data.
 */
export function BookScope({ children }: { children: ReactNode }) {
  const sharing = useSharing();
  const ownerId = sharing.activeBook?.ownerId ?? null;
  const key = ownerId ?? "me";
  // A shared book is reopening: don't flash my own book first.
  if (sharing.restoring) return null;
  return (
    <BudgetProvider key={key} ownerId={ownerId}>
      <InvestmentsProvider key={key} ownerId={ownerId}>
        <TabGuard />
        <LoadGate>{children}</LoadGate>
        <SaveFailedNotice />
      </InvestmentsProvider>
    </BudgetProvider>
  );
}

/** A guest who lands on a tab they weren't given goes to one they were. */
function TabGuard() {
  const { activeBook } = useSharing();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!activeBook) return;
    const tab = tabForPath(pathname);
    if (tab && !activeBook.tabs.includes(tab)) {
      router.replace(TAB_HREF[firstVisibleTab(activeBook.tabs)]);
    }
  }, [activeBook, pathname, router]);
  return null;
}
