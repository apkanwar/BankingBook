"use client";

import { useEffect } from "react";
import { PiggyBank, X } from "lucide-react";
import type { SavingsPlanAdvice } from "@bankingbook/core";
import { btnSecondary } from "@/components/Modal";

/** How long the pop-up stays up before fading, matching the mobile toast. */
const POPUP_MS = 5000;

/** Ahead of pace reads as good news; everything else asks for attention. */
const toneClasses = (a: SavingsPlanAdvice) =>
  a.tone === "ahead"
    ? { box: "border-emerald-200 bg-emerald-50", text: "text-emerald-800", icon: "text-emerald-600" }
    : { box: "border-brand-200 bg-brand-50", text: "text-brand-800", icon: "text-brand-600" };

/** The savings plan, pinned at the top of the Notifications drawer. */
export function SavingsAdviceCard({
  advice,
  onApply,
  onClear,
}: {
  advice: SavingsPlanAdvice;
  onApply: () => void;
  /** Not following this recommendation: hide it until it changes. */
  onClear: () => void;
}) {
  const t = toneClasses(advice);
  return (
    <div className={`m-3 rounded-xl border p-4 ${t.box}`}>
      <div className={`flex items-center gap-2 text-sm font-semibold ${t.text}`}>
        <PiggyBank className={`h-4 w-4 shrink-0 ${t.icon}`} />
        <span className="flex-1">{advice.title}</span>
        <button
          onClick={onClear}
          className="-mr-1 -mt-1 rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-600"
          aria-label="Clear savings plan"
          title="Clear"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className={`mt-1 text-sm ${t.text}`}>{advice.body}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className={`text-xs ${t.text} opacity-80`}>
          {advice.currentPercent}% → {advice.suggestedPercent}% savings
        </span>
        <button className={btnSecondary} onClick={onApply}>
          Apply {advice.suggestedPercent}%
        </button>
      </div>
    </div>
  );
}

/** Top-right pop-up announcing a new savings plan recommendation. */
export function SavingsAdvicePopup({
  advice,
  onReview,
  onDismiss,
  onTimeout,
}: {
  advice: SavingsPlanAdvice;
  onReview: () => void;
  onDismiss: () => void;
  /** Called after POPUP_MS if neither button was used. */
  onTimeout: () => void;
}) {
  const t = toneClasses(advice);
  // Fades out on its own like the mobile toast. Timing out doesn't count as
  // seen, so the bell keeps its badge and the plan stays in Notifications.
  useEffect(() => {
    const id = setTimeout(onTimeout, POPUP_MS);
    return () => clearTimeout(id);
  }, [onTimeout]);
  return (
    <div
      role="status"
      className="fixed right-4 top-16 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-4 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <PiggyBank className={`mt-0.5 h-5 w-5 shrink-0 ${t.icon}`} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-gray-900">{advice.title}</div>
          <p className="mt-0.5 line-clamp-3 text-sm text-gray-500">{advice.body}</p>
          <button
            onClick={onReview}
            className="mt-2 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            Review in Notifications →
          </button>
        </div>
        <button
          onClick={onDismiss}
          className="-mr-1 -mt-1 rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-600"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
