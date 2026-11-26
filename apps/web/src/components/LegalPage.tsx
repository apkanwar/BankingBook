import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { SiteFooter } from "@/components/SiteFooter";

/** Shared shell for the public legal pages (privacy, terms, delete account). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  /** e.g. "Nov 26, 2026" */
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center" aria-label="BankingBook home">
          <Image
            src="/logo.png"
            alt="BankingBook"
            width={1200}
            height={400}
            priority
            className="h-12 w-auto"
          />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        <article className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
          <h1 className="text-center text-4xl font-bold tracking-tight sm:text-5xl">
            {title}
          </h1>
          {updated && (
            <p className="mt-3 text-center text-sm text-gray-500">
              Last Updated: {updated}
            </p>
          )}
          <div className="mt-8 space-y-7 text-base leading-relaxed text-gray-700">
            {children}
          </div>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}

/** A titled section inside a LegalPage. */
export function LegalSection({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="space-y-2">
      <h2 className="text-2xl font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

/** Inline link styled for legal copy. */
export function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  const className =
    "font-medium text-gray-900 underline underline-offset-4 hover:text-brand-dark";
  return href.startsWith("/") ? (
    <Link className={className} href={href}>
      {children}
    </Link>
  ) : (
    <a className={className} href={href}>
      {children}
    </a>
  );
}
