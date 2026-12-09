"use client";

import { useEffect } from "react";
import { PiggyBank, X } from "lucide-react";
import type { SavingsPlanAdvice } from "@bankingbook/core";

/** How long the pop-up stays up before fading, matching the mobile toast. */
const POPUP_MS = 5000;

/** Ahead of pace or beating the goal reads as good news, an out-of-reach goal
 *  as a warning; everything else asks for attention. */
const toneClasses = (a: SavingsPlanAdvice) =>
  a.tone === "ahead" || a.tone === "goalBeaten"
    ? {
        box: "border-emerald-200 bg-emerald-50",
        text: "text-emerald-800",
        icon: "text-emerald-600",
        circle: "bg-emerald-100 text-emerald-700",
      }
    : a.tone === "goalOutOfReach"
      ? {
          box: "border-amber-200 bg-amber-50",
          text: "text-amber-800",
          icon: "text-amber-600",
          circle: "bg-amber-100 text-amber-700",
        }
      : {
          box: "border-brand-200 bg-brand-50",
          text: "text-brand-800",
          icon: "text-brand-600",
          circle: "bg-brand-100 text-brand-700",
        };

/** Size shared by every small button in the Notifications drawer (Mark All as
 *  Read, Clear All, Apply Now); each sets its own colours. */
export const notificationBtn =
  "flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium";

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
    <div className={`border-b px-5 py-4 ${t.box}`}>
      <div className={`flex items-center gap-2 text-sm font-semibold ${t.text}`}>
        {/* Avatar-sized, like an invite's picture (the apps use the same). */}
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${t.circle}`}>
          <PiggyBank className="h-4 w-4" />
        </span>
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
      {advice.action === "changeGoal" ? (
        // The ask is a different yearly goal (lower or higher), not new rates.
        <p className={`mt-1 text-sm ${t.text}`}>{advice.body}</p>
      ) : (
        /* Every month left in the year, as Apply would set it. */
        <ul className={`mt-1 text-sm ${t.text}`}>
          {advice.months.map((m) => (
            <li key={m.month}>
              {m.label}: {m.currentPercent}% → {m.suggestedPercent}%
            </li>
          ))}
        </ul>
      )}
      <button
        onClick={onApply}
        className={`${notificationBtn} mt-3 bg-brand text-white hover:brightness-95`}
      >
        {advice.action === "changeGoal"
          ? `Change Goal to ${advice.suggestedGoalPercent}%`
          : "Apply Now"}
      </button>
    </div>
  );
}

/** Top-right pop-up announcing a new savings plan recommendation. Same look as
 *  the quick-action toast: light blue, blue border and text. */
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
  // Fades out on its own like the mobile toast. Timing out doesn't count as
  // seen, so the bell keeps its badge and the plan stays in Notifications.
  useEffect(() => {
    const id = setTimeout(onTimeout, POPUP_MS);
    return () => clearTimeout(id);
  }, [onTimeout]);
  return (
    <div
      role="status"
      className="fixed right-4 top-16 z-40 flex max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl border border-brand bg-brand-50 py-3 pl-4 pr-3 shadow-lg"
    >
      <PiggyBank className={`mt-0.5 h-4 w-4 shrink-0 ${toneClasses(advice).icon}`} />
      {/* The action sits under the title. */}
      <div className="flex flex-col items-start gap-1">
        <span className="text-sm font-semibold text-brand-700">{advice.title}</span>
        <button
          onClick={onReview}
          className="whitespace-nowrap text-sm font-semibold text-gray-900 hover:underline"
        >
          View Adjustment
        </button>
      </div>
      <button
        onClick={onDismiss}
        className="-mt-0.5 rounded-full p-1 text-brand-700 hover:bg-brand-100"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
