import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { toAvatarPreset } from "@bankingbook/core";
import { createClient } from "@/lib/supabase/server";
import { SiteFooter } from "@/components/SiteFooter";
import { EveryDollar } from "@/components/landing/EveryDollar";
import { BankImport, ContributionRoom, EveryScreen, SavingsGoal } from "@/components/landing/FeaturePictures";
import { InSight } from "@/components/landing/InSight";
import {
  APP_STORE_URL,
  COMPANY,
  CONTACT_EMAIL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  pageMetadata,
} from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  description: SITE_DESCRIPTION,
  path: "/",
});
// The newest Android APK, published as a GitHub Release by
// .github/workflows/android-release.yml. "latest" always serves the newest
// release, so new builds need no change here. Swap for the Google Play
// listing once it's published.
const ANDROID_APK_URL =
  "https://github.com/apkanwar/bankingbook/releases/latest/download/BankingBook.apk";

/** The Android robot head (Simple Icons, CC0). */
function AndroidMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.523 15.341c-.551 0-.999-.449-.999-1s.448-.999.999-.999c.551 0 .999.448.999.999 0 .551-.448 1-.999 1m-11.046 0c-.551 0-.999-.449-.999-1s.448-.999.999-.999c.551 0 .999.448.999.999 0 .551-.448 1-.999 1m11.405-6.02 1.997-3.459a.416.416 0 0 0-.152-.568.416.416 0 0 0-.568.152l-2.022 3.503C15.59 8.244 13.853 7.851 12 7.851s-3.59.393-5.137 1.099L4.841 5.447a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.568l1.997 3.459C2.689 11.187.343 14.659 0 18.761h24c-.344-4.102-2.689-7.574-6.118-9.44" />
    </svg>
  );
}

const FEATURES = [
  {
    Picture: SavingsGoal,
    title: "Zero-Based Budgeting",
    body: "Every dollar gets a job. Set a savings % and BankingBook turns it into a spending cap - underspend sweeps straight into savings.",
  },
  {
    Picture: BankImport,
    title: "Import from Your Bank",
    body: "No bank linking in Canada? No problem. Drop in a CSV or OFX export from Amex, TD, or BMO and BankingBook sorts the dates, amounts, and categories for you.",
  },
  {
    Picture: ContributionRoom,
    title: "TFSA & FHSA Room",
    body: "Track contributions across every account you hold - one-time or recurring - and see your room left before you over-contribute. Plus the savings still sitting idle in chequing.",
  },
  {
    Picture: EveryScreen,
    title: "One App, Everywhere",
    body: "Web, iOS, and Android share the same brain, so your budget math is identical no matter where you open it.",
  },
];

/**
 * Structured data for search engines: what the app is, where it runs, and who
 * makes it. Free while there are no paid plans - update `offers` when pricing
 * launches. No ratings: only add aggregateRating from real, verifiable reviews.
 */
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      url: SITE_URL,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web, iOS, Android",
      inLanguage: "en-CA",
      image: `${SITE_URL}/opengraph-image`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "CAD" },
      publisher: { "@id": `${SITE_URL}/#organization` },
      sameAs: [APP_STORE_URL],
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: COMPANY,
      url: SITE_URL,
      logo: `${SITE_URL}/logo.png`,
      email: CONTACT_EMAIL,
    },
  ],
};

export default async function Landing() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The avatar is a preset stored on the profile (no longer the Google photo),
  // and the name the one set in Profile, if any.
  const { data: profile } = user
    ? await supabase
        .from("profiles")
        .select("avatar, display_name")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };

  const meta = user?.user_metadata ?? {};
  const name =
    ((profile?.display_name as string | null) ?? "").trim() ||
    (meta.full_name as string) ||
    (meta.name as string) ||
    (user?.email ? user.email.split("@")[0]! : "");
  const avatar = toAvatarPreset(profile?.avatar as string | undefined);

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        // Escape "<" so the payload can never close the script tag early.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c"),
        }}
      />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex min-w-0 items-center">
          <Image src="/logo.png" alt="BankingBook" width={1200} height={400} priority className="h-9 w-auto sm:h-12" />
        </div>
        <nav className="flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Store buttons live here on larger screens; on phones they move
              into the hero, above "Open the Dashboard". */}
          <div className="hidden items-center gap-2 sm:flex sm:gap-3">
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Download on the App Store"
              title="Download on the App Store"
              className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand hover:brightness-95"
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
            <a
              href={ANDROID_APK_URL}
              aria-label="Download for Android"
              title="Download for Android"
              className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-white hover:brightness-95"
            >
              <AndroidMark className="h-5 w-5" />
            </a>
          </div>
          {user ? (
            <Link
              href="/dashboard"
              className="press flex shrink-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 shadow-sm hover:bg-gray-50 sm:pr-3"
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
              className="press shrink-0 whitespace-nowrap rounded-full bg-brand px-3 py-2 text-sm font-semibold text-white hover:brightness-95 sm:px-4"
            >
              Sign In
            </Link>
          )}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-6">
        {/* Sized so that on a phone the badge, headline, text and every button
            fit in the first screen; the feature cards can sit below the fold. */}
        {/* It fills the window under the header (4.25rem, 5.5rem from sm), so
            the feature cards start below it and play as they're scrolled to. */}
        <section className="flex min-h-[calc(100svh-4.25rem)] w-full flex-col items-center justify-center pb-10 pt-6 text-center sm:min-h-[calc(100svh-5.5rem)] sm:pb-14 sm:pt-4">
          <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700">
            Built for Canadians 🍁
          </span>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:mt-6 sm:text-5xl">
            Tell every dollar where to go.
          </h1>
          <p className="mt-4 max-w-xl text-base text-gray-500 sm:mt-5 sm:text-lg">
            BankingBook brings the zero-based spreadsheet method into a seamless
            app - plan your month, hit your savings goal, and see exactly where
            your money went.
          </p>
          <div className="mt-6 flex w-full justify-center gap-3 sm:hidden">
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="press flex items-center gap-2 rounded-full border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-100"
            >
              <Image
                src="/appStore.png"
                alt=""
                width={120}
                height={40}
                className="h-5 w-5"
              />
              App Store
            </a>
            <a
              href={ANDROID_APK_URL}
              className="press flex items-center gap-2 rounded-full border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-100"
            >
              <AndroidMark className="h-5 w-5 text-[#3DDC84]" />
              Android
            </a>
          </div>
          <div className="mt-3 flex gap-3 sm:mt-8">
            <Link
              href="/dashboard"
              className="press rounded-full bg-brand px-6 py-3 text-base font-semibold text-white shadow-sm hover:brightness-95"
            >
              Open the Dashboard
            </Link>
          </div>
          <div className="mt-10 flex w-full justify-center sm:mt-12">
            <EveryDollar />
          </div>
        </section>

        <InSight
          aria-labelledby="features-heading"
          className="grid w-full gap-6 pb-24 md:grid-cols-2 lg:grid-cols-4"
        >
          {/* Keeps the heading order h1 → h2 → h3 for screen readers and
              search engines without adding a visible title. */}
          <h2 id="features-heading" className="sr-only">
            Features
          </h2>
          {FEATURES.map((f, n) => (
            <div
              key={f.title}
              style={{ "--n": n } as CSSProperties}
              data-card
              suppressHydrationWarning
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div aria-hidden="true" className="flex h-40 items-center justify-center overflow-hidden rounded-xl bg-brand-50 px-3">
                <f.Picture />
              </div>
              <h3 className="mt-4 px-2 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 px-2 pb-2 text-sm leading-relaxed text-gray-500">
                {f.body}
              </p>
            </div>
          ))}
        </InSight>
      </main>

      <SiteFooter />
    </div>
  );
}
