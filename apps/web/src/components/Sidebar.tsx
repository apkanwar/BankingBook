"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  Receipt,
  Target,
  Gauge,
  BarChart3,
  User,
} from "lucide-react";

// Shared with the mobile bottom TabBar — `short` is the label that fits
// under a tab icon.
export const NAV = [
  { href: "/dashboard", label: "Dashboard", short: "Home", Icon: LayoutDashboard },
  { href: "/income", label: "Income", short: "Income", Icon: Wallet },
  { href: "/expenses", label: "Expenses", short: "Expenses", Icon: Receipt },
  { href: "/plans", label: "Payment Plans", short: "Plans", Icon: Target },
  { href: "/targets", label: "Budget Targets", short: "Targets", Icon: Gauge },
  { href: "/yearly", label: "Yearly", short: "Yearly", Icon: BarChart3 },
  { href: "/profile", label: "Profile", short: "Profile", Icon: User },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white md:flex">
      <Link href="/" className="flex items-center px-6 py-5">
        <Image src="/logo.png" alt="BankingBook" width={1200} height={400} className="h-8 w-auto" />
      </Link>

      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active
                  ? "bg-amber-50 text-amber-700"
                  : "text-gray-600 hover:bg-gray-50"
                }`}
            >
              <item.Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

    </aside>
  );
}
