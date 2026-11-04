"use client";

import { useEffect, useState } from "react";
import { CheckCheck, Trash2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { useConfirm } from "@/components/Confirm";
import { SavingsAdviceCard } from "@/components/SavingsAdvice";
import { NotificationTitle } from "@/components/NotificationTitle";

export function NotificationsDrawer({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const confirm = useConfirm();
  const advice = store.savingsAdvice;
  const hasAny = store.notifications.length > 0 || advice !== null;
  // Confirmation after Apply — the advice itself clears once every month
  // matches its suggestion.
  const [applied, setApplied] = useState<number | null>(null);

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20" />
      <aside
        className="relative flex h-full w-80 flex-col border-l border-gray-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h2 className="text-base font-semibold">Notifications</h2>
          <button
            onClick={onClose}
            className="-m-1 rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-600"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex items-center border-b border-gray-200 px-3 py-2">
          <button
            onClick={store.markAllRead}
            disabled={!hasAny}
            className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-gray-600 hover:bg-brand-100 hover:text-brand-600 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-600"
            aria-label="Mark all as read"
            title="Mark All as Read"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All as Read
          </button>
          <button
            onClick={async () => {
              if (
                await confirm({
                  title: "Clear all notifications?",
                  message:
                    "This permanently deletes every notification in your inbox. This can't be undone.",
                })
              )
                store.clearAll();
            }}
            disabled={!hasAny}
            className="ml-auto flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="Clear all"
            title="Clear All"
          >
            <Trash2 className="h-4 w-4" />
            Clear All
          </button>
        </div>

        <div className="flex-1 overflow-auto">
          {advice && (
            <SavingsAdviceCard
              advice={advice}
              onClear={store.clearSavingsAdvice}
              onApply={() => {
                store.applySavingsCatchUp();
                setApplied(advice.suggestedPercent);
              }}
            />
          )}
          {!advice && applied !== null && (
            <p className="m-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              Savings plan applied — {applied}% for the rest of the year.
            </p>
          )}
          {store.notifications.length === 0 && !advice && applied === null && (
            <p className="p-5 text-sm text-gray-400">You&apos;re all caught up.</p>
          )}
          {store.notifications.map((n) => (
            <div
              key={n.id}
              className={`border-b border-gray-100 px-5 py-4 ${
                n.read ? "" : "bg-brand-50/50"
              }`}
            >
              <div className="flex items-start gap-2">
                {!n.read && (
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    <NotificationTitle title={n.title} />
                  </div>
                  <p className="mt-0.5 text-sm text-gray-500">{n.body}</p>
                  <div className="mt-1 text-xs text-gray-400">{n.date}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
