import type { ReactNode } from "react";
import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { ConfirmProvider } from "@/components/Confirm";
import { BudgetProvider } from "@/lib/store";

// Authenticated, per-user pages — render on demand, never statically
// prerendered (the client-side store hydrates from Supabase per session).
export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <BudgetProvider>
      <ConfirmProvider>
        <div className="flex h-screen overflow-hidden">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main className="flex-1 overflow-y-auto px-8 py-6">{children}</main>
          </div>
        </div>
      </ConfirmProvider>
    </BudgetProvider>
  );
}
