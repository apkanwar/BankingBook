"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCheck, Trash2, X } from "lucide-react";
import { useStore, type AppNotification } from "@/lib/store";
import { useInvestments } from "@/lib/investments";
import { useSharing } from "@/lib/sharing";
import { describeTabs, type BookInvite } from "@bankingbook/core";
import { AvatarImage } from "@/components/BookSwitcher";
import { useConfirm } from "@/components/Confirm";
import { SavingsAdviceCard, notificationBtn } from "@/components/SavingsAdvice";
import { NotificationTitle } from "@/components/NotificationTitle";

export function NotificationsDrawer({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const confirm = useConfirm();
  const inv = useInvestments();
  const advice = store.savingsAdvice;
  const alerts = inv.alerts;
  const sharing = useSharing();
  const invites = sharing.invites;
  const inbox = [
    ...invites.map((invite) => ({ kind: "invite" as const, at: invite.at, invite })),
    ...store.notifications.map((n) => ({ kind: "note" as const, at: n.at, n })),
  ].sort((x, y) => y.at.localeCompare(x.at));
  const hasAny = store.notifications.length > 0 || advice !== null;
  // Confirmation after Apply — the advice itself clears once every month
  // matches its suggestion.
  const [applied, setApplied] = useState<string | null>(null);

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
            className={`${notificationBtn} text-gray-600 hover:bg-brand-100 hover:text-brand-600 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-600`}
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
            className={`${notificationBtn} ml-auto text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:hover:bg-transparent`}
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
                store.applySavingsAdvice();
                setApplied(
                  advice.action === "changeGoal"
                    ? `Goal changed to ${advice.suggestedGoalPercent}% for ${advice.key.slice(0, 4)}.`
                    : `Savings plan applied - ${advice.suggestedPercent}% for the rest of the year.`,
                );
              }}
            />
          )}
          {!advice && applied !== null && (
            <p className="border-b border-emerald-100 bg-emerald-50 px-5 py-4 text-sm text-emerald-800">
              {applied}
            </p>
          )}
          {/* Room warnings are computed, not stored: they stay until the
              contributions change. */}
          {alerts.map((a) => (
            <div
              key={a.kind}
              className={`border-b px-5 py-4 text-sm ${
                a.level === "over"
                  ? "border-red-100 bg-red-50 text-red-800"
                  : "border-amber-100 bg-amber-50 text-amber-800"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {a.title}
              </div>
              <p className="mt-1">{a.body}</p>
              <Link
                href="/investments"
                onClick={onClose}
                className="mt-2 inline-block text-xs font-semibold underline underline-offset-2"
              >
                Review Investments
              </Link>
            </div>
          ))}
          {store.notifications.length === 0 &&
            !advice &&
            alerts.length === 0 &&
            invites.length === 0 &&
            applied === null && (
            <p className="p-5 text-sm text-gray-400">You&apos;re all caught up.</p>
          )}
          {/* Invites and notifications together, newest first (the advice
              and room alerts above are always current). */}
          {inbox.map((item) =>
            item.kind === "invite" ? (
              <InviteCard
                key={item.invite.id}
                invite={item.invite}
                onAccept={async () => {
                  await sharing.respond(item.invite, true);
                  onClose();
                }}
                onDecline={() => void sharing.respond(item.invite, false)}
              />
            ) : (
              <NotificationRow key={item.n.id} n={item.n} />
            ),
          )}
        </div>
      </aside>
    </div>
  );
}

/** An invite to someone's banking book: Accept, or ✕ to decline. */
function InviteCard({
  invite,
  onAccept,
  onDecline,
}: {
  invite: BookInvite;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="border-b border-brand-100 bg-brand-50 px-5 py-4 text-sm text-brand-900">
      <div className="flex items-center gap-2">
        <AvatarImage avatar={invite.avatar} size={28} />
        <div className="min-w-0 flex-1 font-semibold">
          {invite.name} shared their Banking Book
        </div>
        <button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            onDecline();
          }}
          className="-mr-1 shrink-0 self-start rounded-full p-1 text-brand-400 hover:bg-brand-100 hover:text-brand-700 disabled:opacity-50"
          aria-label="Decline invite"
          title="Decline"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 text-brand-800">
        You&apos;ll be able to view {describeTabs(invite.tabs)}. You can&apos;t change anything in it.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            onAccept();
          }}
          className={`${notificationBtn} bg-brand px-3 text-white hover:brightness-95 disabled:opacity-50`}
        >
          Accept
        </button>
      </div>
    </div>
  );
}

/** A stored notification: unread dot, title, body, date, and ✕. */
function NotificationRow({ n }: { n: AppNotification }) {
  const store = useStore();
  return (
    <div
      className={`border-b border-gray-100 px-5 py-4 ${
        n.read ? "" : "bg-brand-50/50"
      }`}
    >
      <div className="flex items-start gap-2">
        {!n.read && (
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">
            <NotificationTitle title={n.title} />
          </div>
          <p className="mt-0.5 text-sm text-gray-500">{n.body}</p>
          <div className="mt-1 text-xs text-gray-400">{n.date}</div>
        </div>
        <button
          onClick={() => store.deleteNotification(n.id)}
          className="-mr-1 -mt-1 shrink-0 rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-600"
          aria-label="Clear notification"
          title="Clear"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
