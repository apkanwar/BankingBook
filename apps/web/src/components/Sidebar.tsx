"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  Receipt,
  Target,
  BarChart3,
  PiggyBank,
  ChevronDown,
} from "lucide-react";
import type { BookTab } from "@bankingbook/core";
import { useStore } from "@/lib/store";
import { useSharing } from "@/lib/sharing";
import { AvatarImage, BookList } from "./BookSwitcher";

// Shared with the mobile bottom TabBar — `short` is the label that fits
// under a tab icon. Profile isn't listed: it's drawn with the user's own
// picture (and the book switcher) by each nav.
export const NAV: {
  href: string;
  label: string;
  short: string;
  tab: BookTab;
  Icon: typeof Wallet;
}[] = [
  { href: "/dashboard", label: "Dashboard", short: "Home", tab: "dashboard", Icon: LayoutDashboard },
  { href: "/income", label: "Income", short: "Income", tab: "income", Icon: Wallet },
  { href: "/expenses", label: "Expenses", short: "Expenses", tab: "expenses", Icon: Receipt },
  { href: "/plans", label: "Payment Plans", short: "Plans", tab: "plans", Icon: Target },
  { href: "/investments", label: "Investments", short: "Invest", tab: "investments", Icon: PiggyBank },
  { href: "/yearly", label: "Yearly", short: "Yearly", tab: "yearly", Icon: BarChart3 },
];

/** The nav items the open book shows (a shared book may hide some). */
export function useVisibleNav() {
  const { canSee } = useSharing();
  return NAV.filter((item) => canSee(item.tab));
}

const linkClass = (active: boolean) =>
  // Every link carries a 1px border (transparent when idle) so the selected
  // one's blue outline doesn't shift the text.
  `flex items-center gap-3 rounded-full border px-3 py-2 text-sm font-medium transition-colors ${
    active
      ? "border-brand bg-brand-50 text-brand-700"
      : "border-transparent text-gray-600 hover:bg-brand-100"
  }`;

export function Sidebar() {
  const pathname = usePathname();
  const nav = useVisibleNav();
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white md:flex">
      <Link href="/" className="flex items-center px-6 py-5">
        <Image src="/logo.png" alt="BankingBook" width={1200} height={400} className="h-8 w-auto" />
      </Link>

      <nav className="flex-1 space-y-1 px-3">
        {nav.map((item) => (
          <Link key={item.href} href={item.href} className={linkClass(pathname.startsWith(item.href))}>
            <item.Icon className="h-4 w-4" />
            {item.label}
          </Link>
        ))}
        <ProfileRow active={pathname.startsWith("/profile")} />
      </nav>
    </aside>
  );
}

/** Profile, drawn with the user's picture, and the arrow that opens the
 *  books they can switch between. */
function ProfileRow({ active }: { active: boolean }) {
  const { user } = useStore();
  const { activeBook } = useSharing();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <div className={`${linkClass(active)} !gap-0 !p-0`}>
        <Link href="/profile" className="flex min-w-0 flex-1 items-center gap-3 py-1.5 pl-2 pr-1">
          <AvatarImage avatar={user?.avatar} size={24} />
          <span className="min-w-0">
            <span className="block">Profile</span>
            {activeBook && (
              <span className="block truncate text-3xs font-normal text-gray-500">
                Viewing {activeBook.name}&apos;s book
              </span>
            )}
          </span>
        </Link>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label="Switch banking book"
          aria-expanded={open}
          className="mr-1 rounded-full p-1.5 text-gray-500 hover:bg-brand-100 hover:text-gray-800"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
            <BookList onPicked={() => setOpen(false)} />
          </div>
        </>
      )}
    </div>
  );
}
