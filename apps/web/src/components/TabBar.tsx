"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useStore } from "@/lib/store";
import { useVisibleNav } from "./Sidebar";
import { AvatarImage } from "./BookSwitcher";

/**
 * Bottom tab bar for phone-sized viewports — the Sidebar's counterpart
 * (Sidebar is hidden below `md`, this is hidden at `md` and up). Fixed to the
 * bottom with safe-area padding for iPhone home indicators. Books are switched
 * from the Profile page here.
 */
export function TabBar() {
  const pathname = usePathname();
  const nav = useVisibleNav();
  const { user } = useStore();
  const profileActive = pathname.startsWith("/profile");
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 grid border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      style={{ gridTemplateColumns: `repeat(${nav.length + 1}, minmax(0, 1fr))` }}
    >
      {nav.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-col items-center gap-1 py-2 text-3xs font-medium ${
              active ? "text-brand-600" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <item.Icon className="h-5 w-5" />
            {item.short}
          </Link>
        );
      })}
      <Link
        href="/profile"
        className={`flex flex-col items-center gap-1 py-2 text-3xs font-medium ${
          profileActive ? "text-brand-600" : "text-gray-500 hover:text-gray-700"
        }`}
      >
        <AvatarImage
          avatar={user?.avatar}
          size={20}
          className={profileActive ? "ring-2 ring-brand" : ""}
        />
        Profile
      </Link>
    </nav>
  );
}
