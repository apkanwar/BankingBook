import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Sidebar } from "@/components/Sidebar";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { ConfirmProvider } from "@/components/Confirm";
import { BookScope } from "@/components/BookScope";
import { SharedBookBanner } from "@/components/BookSwitcher";
import { SharingProvider } from "@/lib/sharing";

// Authenticated, per-user pages — render on demand, never statically
// prerendered (the client-side store hydrates from Supabase per session).
export const dynamic = "force-dynamic";

// Private, signed-in pages: never index them (robots.txt also disallows them).
export const metadata: Metadata = {
  // `absolute`, not `default`: a default still runs through the root
  // layout's "%s | BankingBook" template and read "BankingBook | BankingBook".
  title: { absolute: "BankingBook", template: "%s | BankingBook" },
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SharingProvider>
      <BookScope>
        <ConfirmProvider>
          <div className="flex h-screen overflow-hidden">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <SharedBookBanner />
              <TopBar />
              {/* Extra bottom padding below md clears the fixed TabBar. */}
              <main className="flex-1 overflow-y-auto px-4 py-6 pb-24 md:px-8 md:pb-6">
                {children}
              </main>
            </div>
            <TabBar />
          </div>
        </ConfirmProvider>
      </BookScope>
    </SharingProvider>
  );
}
