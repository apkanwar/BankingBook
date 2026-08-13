"use client";

import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Card } from "./Card";
import { useStore } from "@/lib/store";

/**
 * Presentation-only paywall for pro features. The real enforcement is RLS:
 * category-goal writes require a live `entitlements` row, so a free client
 * bypassing this gate still can't persist anything.
 */
export function ProGate({ children }: { children: ReactNode }) {
  const store = useStore();
  if (store.isPro) return <>{children}</>;
  return (
    <Card className="mx-auto max-w-lg text-center">
      <div className="flex flex-col items-center gap-3 py-8">
        <span className="rounded-full bg-amber-50 p-3 text-amber-500">
          <Sparkles className="h-6 w-6" />
        </span>
        <h2 className="text-lg font-semibold">Smart Budget Targets is a Pro feature</h2>
        <p className="max-w-sm text-sm text-gray-500">
          Get adaptive per-category spend limits built from your own history,
          realistic reduction nudges, and a savings plan that rebalances the
          rest of your year when a month goes sideways.
        </p>
        <p className="text-xs text-gray-400">
          Banking Book Pro is coming soon — stay tuned.
        </p>
      </div>
    </Card>
  );
}
