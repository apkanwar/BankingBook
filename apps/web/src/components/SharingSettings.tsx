"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  ALL_BOOK_TABS,
  BOOK_TABS,
  firstVisibleTab,
  type BookMember,
  type BookTab,
  type InviteResult,
  type ShareStatus,
} from "@bankingbook/core";
import { Card } from "./Card";
import { inputClass, iconDelete } from "./Modal";
import { useConfirm } from "./Confirm";
import { AvatarImage, BookList } from "./BookSwitcher";
import { TAB_HREF } from "./BookScope";
import { useSharing } from "@/lib/sharing";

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

function TabChecks({
  value,
  onChange,
  idPrefix,
}: {
  value: BookTab[];
  onChange: (tabs: BookTab[]) => void;
  idPrefix: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {BOOK_TABS.map((t) => {
        const on = value.includes(t.id);
        return (
          <label
            key={t.id}
            htmlFor={`${idPrefix}-${t.id}`}
            className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
              on
                ? "border-brand bg-brand-50 text-brand-700"
                : "border-gray-200 text-gray-600 hover:bg-brand-100"
            }`}
          >
            <input
              id={`${idPrefix}-${t.id}`}
              type="checkbox"
              checked={on}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, t.id] : value.filter((x) => x !== t.id))
              }
              className="accent-brand"
            />
            {t.label}
          </label>
        );
      })}
    </div>
  );
}

function InviteCard() {
  const sharing = useSharing();
  const [email, setEmail] = useState("");
  const [tabs, setTabs] = useState<BookTab[]>(ALL_BOOK_TABS);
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
    const result = await sharing.invite(email, tabs);
    setBusy(false);
    setSent(result.sent);
    setFailed(result.failed);
    // Keep only the addresses that still need fixing.
    setEmail(result.failed.map((f) => f.email).filter(Boolean).join(", "));
  };

  return (
    <Card title="Share Your Book">
      <p className="mb-4 text-sm text-gray-500">
        Let a partner, family member or advisor follow your budget. They can look, but
        not change anything. If they don&apos;t have BankingBook yet, the invite waits
        for them to sign up with this email.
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
          <TabChecks value={tabs} onChange={setTabs} idPrefix="invite" />
          <p className="mt-2 text-xs text-gray-400">
            Dashboard and Yearly only show data from the other tabs you share.
          </p>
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

const STATUS_STYLE: Record<ShareStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  accepted: "bg-emerald-50 text-emerald-700",
  declined: "bg-gray-100 text-gray-500",
};

function MembersCard() {
  const sharing = useSharing();
  if (sharing.readOnly || sharing.members.length === 0) return null;
  return (
    <Card title="People With Access">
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
  const who = member.name ?? member.email;
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <AvatarImage avatar={member.avatar} size={32} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{who}</div>
          {member.name && <div className="truncate text-xs text-gray-500">{member.email}</div>}
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[member.status]}`}
        >
          {member.status}
        </span>
        <button
          onClick={() => setEditing((v) => !v)}
          className="rounded-full px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
        >
          {editing ? "Done" : "Edit Tabs"}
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
        <div className="mt-3 pl-11">
          <TabChecks
            value={member.tabs}
            onChange={(tabs) => sharing.updateMemberTabs(member.id, tabs)}
            idPrefix={`member-${member.id}`}
          />
          {member.tabs.length === 1 && (
            <p className="mt-2 text-xs text-gray-400">
              Keep at least one tab, or remove them instead.
            </p>
          )}
        </div>
      )}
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
                  {b.tabs.length === ALL_BOOK_TABS.length
                    ? "Every tab"
                    : BOOK_TABS.filter((t) => b.tabs.includes(t.id))
                        .map((t) => t.label)
                        .join(", ")}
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
