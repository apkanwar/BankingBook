"use client";

import type { ReactNode } from "react";
import { btnPrimary } from "./Modal";
import { useStore } from "@/lib/store";

/** The app, or a retry when the book couldn't be read. An empty book would
 *  look like lost data, and anything added to it wouldn't be saved. */
export function LoadGate({ children }: { children: ReactNode }) {
  const { loadFailed } = useStore();
  if (!loadFailed) return <>{children}</>;
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-semibold">Your Book Couldn&apos;t Load</h1>
      <p className="max-w-sm text-sm text-gray-500">
        Your data is safe. Check your connection, then try again.
      </p>
      <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>
        Try Again
      </button>
    </main>
  );
}
