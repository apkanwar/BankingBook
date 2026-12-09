"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, Eye } from "lucide-react";
import { toAvatarPreset } from "@bankingbook/core";
import { useStore } from "@/lib/store";
import { useSharing } from "@/lib/sharing";

/** A round preset profile picture. */
export function AvatarImage({
  avatar,
  size,
  className = "",
}: {
  avatar: string | null | undefined;
  size: number;
  className?: string;
}) {
  return (
    <Image
      src={`/profile/${toAvatarPreset(avatar)}.png`}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 rounded-full ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/** "My Book" plus every book shared with me; picking one opens it. */
export function BookList({ onPicked }: { onPicked?: () => void }) {
  const { user } = useStore();
  const sharing = useSharing();
  const activeId = sharing.activeBook?.ownerId ?? null;

  // Stays on the current page: TabGuard moves on only if the book hides it.
  const pick = (ownerId: string | null) => {
    onPicked?.();
    if (ownerId !== activeId) sharing.switchBook(ownerId);
  };

  const rows = [
    { ownerId: null as string | null, name: "My Book", avatar: user?.avatar ?? null },
    ...sharing.books.map((b) => ({
      ownerId: b.ownerId as string | null,
      name: b.name,
      avatar: b.avatar,
    })),
  ];

  return (
    <div role="menu" aria-label="Banking books">
      {rows.map((r) => {
        const active = r.ownerId === activeId;
        return (
          <button
            key={r.ownerId ?? "me"}
            role="menuitemradio"
            aria-checked={active}
            onClick={() => pick(r.ownerId)}
            className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-gray-50"
          >
            <AvatarImage avatar={r.avatar} size={28} />
            <span className="flex-1 whitespace-nowrap text-sm font-medium text-gray-800">
              {r.name}
            </span>
            {active && <Check className="h-4 w-4 text-brand-600" />}
          </button>
        );
      })}
      <div className="my-1 border-t border-gray-100" />
      <Link
        href="/profile?tab=sharing"
        onClick={onPicked}
        className="block px-3 py-2 text-sm font-medium text-brand-700 hover:bg-gray-50"
      >
        Manage Sharing →
      </Link>
    </div>
  );
}

/** Shown above every page while someone else's book is open. */
export function SharedBookBanner() {
  const sharing = useSharing();
  const book = sharing.activeBook;
  if (!book) return null;
  return (
    <div className="flex items-center justify-center gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2 text-sm text-brand-800">
      <Eye className="h-4 w-4 shrink-0" />
      <span className="truncate">
        Viewing <strong>{book.name}&apos;s</strong> book · View only
      </span>
      <button
        onClick={() => sharing.switchBook(null)}
        className="ml-1 shrink-0 rounded-full border border-brand-200 bg-white px-3 py-0.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
      >
        Back to Mine
      </button>
    </div>
  );
}
