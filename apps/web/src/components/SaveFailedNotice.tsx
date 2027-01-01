"use client";

import { useEffect, useState } from "react";
import { CircleAlert, X } from "lucide-react";
import { onSaveFailed } from "@/lib/supabase/db";

/** Says so when a change couldn't be saved, until it's closed. One notice
 *  however many fail: offline, every change does. */
export function SaveFailedNotice() {
  const [failed, setFailed] = useState(false);
  useEffect(() => onSaveFailed(() => setFailed(true)), []);
  if (!failed) return null;
  return (
    <div
      role="alert"
      className="fixed bottom-20 right-4 z-60 flex max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl border border-red-200 bg-red-50 py-3 pl-4 pr-3 text-sm text-red-800 shadow-lg md:bottom-4"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
      <div className="flex max-w-xs flex-col items-start gap-1">
        <span className="font-semibold">Your Last Change Wasn&apos;t Saved</span>
        <span>Check your connection, then reload and make it again.</span>
        <button
          onClick={() => window.location.reload()}
          className="font-semibold text-gray-900 hover:underline"
        >
          Reload
        </button>
      </div>
      <button
        onClick={() => setFailed(false)}
        className="-mt-0.5 rounded-full p-1 hover:bg-red-100"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
