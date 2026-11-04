import Link from "next/link";
import Image from "next/image";
import { Target, Upload, Smartphone } from "lucide-react";
import { toAvatarPreset } from "@bankingbook/core";
import { createClient } from "@/lib/supabase/server";

const FEATURES = [
  {
    Icon: Target,
    title: "Zero-Based Budgeting",
    body: "Every dollar gets a job. Set a savings % and BankingBook turns it into a spending cap — underspend sweeps straight into savings.",
  },
  {
    Icon: Upload,
    title: "Import from Your Bank",
    body: "No bank linking in Canada? No problem. Drop in a CSV or OFX export from Amex, TD, or BMO and BankingBook sorts the dates, amounts, and categories for you.",
  },
  {
    Icon: Smartphone,
    title: "One App, Everywhere",
    body: "Web, iOS, and Android share the same brain, so your budget math is identical no matter where you open it.",
  },
];

export default async function Landing() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const meta = user?.user_metadata ?? {};
  const name =
    (meta.full_name as string) ||
    (meta.name as string) ||
    (user?.email ? user.email.split("@")[0]! : "");

  // The avatar is a preset stored on the profile (no longer the Google photo).
  const { data: profile } = user
    ? await supabase.from("profiles").select("avatar").eq("id", user.id).maybeSingle()
    : { data: null };
  const avatar = toAvatarPreset(profile?.avatar as string | undefined);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex min-w-0 items-center">
          <Image src="/logo.png" alt="BankingBook" width={1200} height={400} priority className="h-9 w-auto sm:h-12" />
        </div>
        <nav className="flex shrink-0 items-center gap-2 sm:gap-3">
          <a
            href="https://apps.apple.com/us/app/banking-book/id6783594825"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Download on the App Store"
            title="Download on the App Store"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand hover:brightness-95"
          >
            <Image
              src="/appStore.png"
              alt="Download on the App Store"
              width={120}
              height={40}
              // The glyph ships black; brightness-0 + invert renders it white.
              className="h-7 w-7 brightness-0 invert"
            />
          </a>
          {user ? (
            <Link
              href="/dashboard"
              className="flex shrink-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 shadow-sm hover:bg-gray-50 sm:pr-3"
            >
              <Image
                src={`/profile/${avatar}.png`}
                alt={name}
                width={32}
                height={32}
                className="h-8 w-8 rounded-full"
              />
              <span className="hidden text-sm font-semibold sm:inline">{name}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="shrink-0 whitespace-nowrap rounded-full bg-brand px-3 py-2 text-sm font-semibold text-white hover:brightness-95 sm:px-4"
            >
              Sign In
            </Link>
          )}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-6">
        <section className="flex flex-col items-center py-20 text-center">
          <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700">
            Built for Canadians 🍁
          </span>
          <h1 className="mt-6 max-w-3xl text-5xl font-bold leading-tight tracking-tight">
            Tell every dollar where to go.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-gray-500">
            BankingBook brings the zero-based spreadsheet method into a seamless
            app — plan your month, hit your savings goal, and see exactly where
            your money went.
          </p>
          <div className="mt-8 flex gap-3">
            <Link
              href="/dashboard"
              className="rounded-full bg-brand px-6 py-3 text-base font-semibold text-white shadow-sm hover:brightness-95"
            >
              Open the Dashboard
            </Link>
          </div>
        </section>

        <section className="grid w-full gap-6 pb-24 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <f.Icon className="h-8 w-8 text-brand-500" />
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-500">
                {f.body}
              </p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-gray-200 py-6 text-sm text-black">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6">
          <p>© {new Date().getFullYear()} RezPoint Inc.</p>
          <Link
            href="/privacy-policy"
            className="font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900"
          >
            Privacy Policy
          </Link>
        </div>
      </footer>
    </div>
  );
}
