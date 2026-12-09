"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Trash2 } from "lucide-react";
import {
  SHAREABLE_TABS,
  bookTabLabel,
  describeTabs,
  firstVisibleTab,
  planPickSummary,
  withPlanIds,
  withTab,
  type BookMember,
  type InviteResult,
  type ShareScope,
  type ShareStatus,
} from "@bankingbook/core";
import { Card } from "./Card";
import { inputClass, iconDelete } from "./Modal";
import { useConfirm } from "./Confirm";
import { AvatarImage, BookList } from "./BookSwitcher";
import { TAB_HREF } from "./BookScope";
import { useSharing } from "@/lib/sharing";
import { useStore } from "@/lib/store";

/** Profile → Sharing: invite people, manage their access, and the books
 *  others have shared with me. */
export function SharingSettings() {
  return (
    <>
      <InviteCard />
      <MembersCard />
      <SharedWithMeCard />
    </>
  );
}

/** Profile → About on phones, where there's no sidebar arrow to switch books. */
export function BookSwitcherCard() {
  const { books } = useSharing();
  if (books.length === 0) return null;
  return (
    <Card title="Banking Book" className="md:hidden">
      <div className="-mx-3">
        <BookList />
      </div>
    </Card>
  );
}

/** Payment Plans / Investments pills, and which plans when Plans is on. */
function ScopePicker({
  value,
  onChange,
  idPrefix,
}: {
  value: ShareScope;
  onChange: (scope: ShareScope) => void;
  idPrefix: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {SHAREABLE_TABS.map((tab) => {
          const on = value.tabs.includes(tab);
          return (
            <label
              key={tab}
              htmlFor={`${idPrefix}-${tab}`}
              className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-300 ${
                on
                  ? "border-brand bg-brand-50 font-medium text-brand-700"
                  : "border-gray-200 text-gray-600 hover:bg-brand-100"
              }`}
            >
              <input
                id={`${idPrefix}-${tab}`}
                type="checkbox"
                checked={on}
                onChange={(e) => onChange(withTab(value, tab, e.target.checked))}
                className="sr-only"
              />
              {bookTabLabel(tab)}
            </label>
          );
        })}
      </div>
      {value.tabs.includes("plans") && (
        <PlanSelect value={value.planIds} onChange={(planIds) => onChange(withPlanIds(value, planIds))} />
      )}
    </div>
  );
}

/** A dropdown of my plans: "All Plans" (null, including future ones) or some.
 *  Unticking the last one turns Payment Plans off (see withPlanIds). */
function PlanSelect({
  value,
  onChange,
}: {
  value: string[] | null;
  onChange: (planIds: string[] | null) => void;
}) {
  const { plans } = useStore();
  const [open, setOpen] = useState(false);
  const chosen = value ?? plans.map((p) => p.id);
  const summary = planPickSummary(value, plans);
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    onChange(next);
  };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`${inputClass} flex items-center justify-between text-left`}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="listbox"
            aria-multiselectable
            className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
          >
            <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium hover:bg-gray-50">
              <input
                type="checkbox"
                checked={value === null}
                onChange={(e) => onChange(e.target.checked ? null : [])}
                className="accent-brand"
              />
              All Plans
              <span className="text-xs font-normal text-gray-400">(including new ones)</span>
            </label>
            {plans.length > 0 && <div className="my-1 border-t border-gray-100" />}
            {plans.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={chosen.includes(p.id)}
                  onChange={() => toggle(p.id)}
                  className="accent-brand"
                />
                <span className="truncate">{p.name}</span>
              </label>
            ))}
            {plans.length === 0 && (
              <p className="px-3 py-2 text-sm text-gray-400">You don&apos;t have any plans yet.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function InviteCard() {
  const sharing = useSharing();
  const [email, setEmail] = useState("");
  const [scope, setScope] = useState<ShareScope>({ tabs: [...SHAREABLE_TABS], planIds: null });
  const [failed, setFailed] = useState<InviteResult["failed"]>([]);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (sharing.readOnly) {
    return (
      <Card title="Share Your Book">
        <p className="text-sm text-gray-500">
          Switch back to your own book to invite people to it.
        </p>
      </Card>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const result = await sharing.invite(email, scope);
    setBusy(false);
    setSent(result.sent);
    setFailed(result.failed);
    // Keep only the addresses that still need fixing.
    setEmail(result.failed.map((f) => f.email).filter(Boolean).join(", "));
  };

  return (
    <Card title="Share Your Book">
      <p className="mb-4 text-sm text-gray-500">
        Let a partner, family member or advisor follow your payment plans, expenses or investments in{" "}
        <strong className="font-semibold text-gray-700">View Only Mode</strong>.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <input
          type="text"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Their email (separate several with commas)"
          aria-label="Emails to invite"
          className={inputClass}
        />
        <div>
          <div className="mb-2 text-sm font-medium text-gray-700">What they can see</div>
          <ScopePicker value={scope} onChange={setScope} idPrefix="invite" />
          <p className="mt-2 text-xs text-gray-400">They&apos;ll see only what you pick here.</p>
        </div>
        {failed.length > 0 && (
          <ul className="space-y-1 text-sm text-red-600">
            {failed.map((f) => (
              <li key={f.email || "all"}>{f.email ? `${f.email}: ${f.error}` : f.error}</li>
            ))}
          </ul>
        )}
        {sent.length > 0 && (
          <p className="text-sm text-emerald-700">
            {sent.length === 1 ? "Invite" : "Invites"} sent to {sent.join(", ")}.
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Send Invites"}
        </button>
      </form>
    </Card>
  );
}

/** "2 Payment Plans, Expenses and Investments" */
function describeScope(
  member: Pick<BookMember, "tabs" | "planIds">,
  plans: { id: string; name: string }[],
): string {
  const parts: string[] = [];
  if (member.tabs.includes("plans")) {
    if (member.planIds === null) parts.push("All Payment Plans");
    else if (member.planIds.length === 1)
      parts.push(plans.find((p) => p.id === member.planIds![0])?.name ?? "1 Payment Plan");
    else parts.push(`${member.planIds.length} Payment Plans`);
  }
  if (member.tabs.includes("expenses")) parts.push("Expenses");
  if (member.tabs.includes("investments")) parts.push("Investments");
  if (parts.length <= 2) return parts.join(" and ");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

const STATUS_STYLE: Record<ShareStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  accepted: "bg-emerald-50 text-emerald-700",
  declined: "bg-gray-100 text-gray-500",
};

function MembersCard() {
  const sharing = useSharing();
  if (sharing.readOnly || sharing.members.length === 0) return null;
  return (
    <Card title="Invites Sent">
      <ul className="divide-y divide-gray-100">
        {sharing.members.map((m) => (
          <MemberRow key={m.id} member={m} />
        ))}
      </ul>
    </Card>
  );
}

function MemberRow({ member }: { member: BookMember }) {
  const sharing = useSharing();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const { plans } = useStore();
  const who = member.name ?? member.email;
  // Only people with an account have a picture.
  const hasAccount = member.name != null;
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      {hasAccount && <AvatarImage avatar={member.avatar} size={32} className="shrink-0" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate text-sm font-medium">{who}</div>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[member.status]}`}
          >
            {member.status}
          </span>
        </div>
        {hasAccount && <div className="truncate text-xs text-gray-500">{member.email}</div>}
        <div className="mt-1 flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate text-xs text-gray-500">
            {describeScope(member, plans)}
          </div>
          <button
            onClick={() => setEditing((v) => !v)}
            className="rounded-full px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
          >
            {editing ? "Done" : "Edit"}
          </button>
          <button
            onClick={async () => {
              if (
                await confirm({
                  title: `Remove ${who}?`,
                  message: "They'll lose access to your book right away.",
                  confirmLabel: "Remove",
                })
              )
                sharing.removeMember(member.id);
            }}
            className={iconDelete}
            aria-label={`Remove ${who}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
        {editing && (
          <div className="mt-3">
            <ScopePicker
              value={{ tabs: member.tabs, planIds: member.planIds }}
              onChange={(scope) => {
                // A share needs something in it: remove them instead.
                if (scope.tabs.length > 0) sharing.updateMemberScope(member.id, scope);
              }}
              idPrefix={`member-${member.id}`}
            />
            <p className="mt-2 text-xs text-gray-400">
              Keep at least one thing shared, or remove them instead.
            </p>
          </div>
        )}
      </div>
    </li>
  );
}

function SharedWithMeCard() {
  const sharing = useSharing();
  const confirm = useConfirm();
  const router = useRouter();
  if (sharing.books.length === 0) return null;
  return (
    <Card title="Shared With You">
      <ul className="divide-y divide-gray-100">
        {sharing.books.map((b) => {
          const open = sharing.activeBook?.ownerId === b.ownerId;
          return (
            <li key={b.ownerId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <AvatarImage avatar={b.avatar} size={32} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{b.name}&apos;s Book</div>
                <div className="truncate text-xs text-gray-500">
                  {describeTabs(b.tabs)}
                </div>
              </div>
              <button
                disabled={open}
                onClick={() => {
                  sharing.switchBook(b.ownerId);
                  router.push(TAB_HREF[firstVisibleTab(b.tabs)]);
                }}
                className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white hover:brightness-95 disabled:bg-gray-200 disabled:text-gray-500"
              >
                {open ? "Open" : "View"}
              </button>
              <button
                onClick={async () => {
                  if (
                    await confirm({
                      title: `Leave ${b.name}'s book?`,
                      message: "You'll need a new invite to see it again.",
                      confirmLabel: "Leave",
                    })
                  )
                    await sharing.leave(b.ownerId);
                }}
                className="rounded-full px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                Leave
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
