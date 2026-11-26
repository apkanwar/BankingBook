import Link from "next/link";
import { COMPANY } from "@/lib/seo";

const LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/delete-account", label: "Delete Account" },
];

/** Footer for the public pages: legal links stay one click from anywhere. */
export function SiteFooter() {
  return (
    <footer className="border-t border-gray-200 py-6 text-sm text-black">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-6 sm:flex-row sm:justify-between">
        <p>
          © {new Date().getFullYear()} {COMPANY}
        </p>
        <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
