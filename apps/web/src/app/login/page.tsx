"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const PRIVACY_POLICY_URL = "/privacy-policy";
const TERMS_URL = "/terms";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const [loading, setLoading] = useState<"google" | "apple" | null>(null);
  const hadError = params.get("error") !== null;

  async function signInWith(provider: "google" | "apple") {
    setLoading(provider);
    const supabase = createClient();
    const next = params.get("next") ?? "/dashboard";
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`,
        // `prompt` is Google-specific; always show its account chooser.
        ...(provider === "google"
          ? { queryParams: { prompt: "select_account" } }
          : {}),
      },
    });
    if (error) setLoading(null); // otherwise the browser navigates away
  }

  return (
    <div className="flex min-h-screen flex-col items-center px-6 py-8">
      <div className="flex w-full flex-1 items-center justify-center">
        <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-center">
            <Image src="/logo.png" alt="BankingBook" width={1200} height={400} priority className="h-12 w-auto" />
          </div>
          <p className="mt-4 mb-12 text-center text-sm text-gray-500">
            Sign in to plan every dollar.
          </p>

          {hadError && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-center text-sm text-red-600">
              Sign-in failed. Please try again.
            </p>
          )}

          {/* Google's 4-color gradient as a 2px border: gradient fill on the
              wrapper, padding shows it as a ring, white button sits inside. */}
          <div
            className={`mt-6 rounded-full bg-[linear-gradient(to_right,#4285F4,#34A853,#FBBC05,#EA4335)] p-0.5 transition ${
              loading !== null ? "opacity-60" : ""
            }`}
          >
            <button
              onClick={() => signInWith("google")}
              disabled={loading !== null}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.75 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
            >
              <GoogleMark />
              {loading === "google" ? "Redirecting…" : "Continue with Google"}
            </button>
          </div>

          <button
            onClick={() => signInWith("apple")}
            disabled={loading !== null}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-gray-900 disabled:opacity-60"
          >
            <AppleMark />
            {loading === "apple" ? "Redirecting…" : "Continue with Apple"}
          </button>
        </div>
      </div>

      <p className="max-w-sm text-center text-xs leading-5 text-gray-500">
        By signing in, you agree to our{" "}
        <a
          href={TERMS_URL}
          className="font-medium text-gray-700 underline underline-offset-2"
        >
          Terms of Service
        </a>{" "}
        and{" "}
        <a
          href={PRIVACY_POLICY_URL}
          className="font-medium text-gray-700 underline underline-offset-2"
        >
          Privacy Policy
        </a>
        .
      </p>
    </div>
  );
}

function AppleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.05 12.04c-.03-2.5 2.04-3.7 2.13-3.76-1.16-1.7-2.97-1.93-3.61-1.96-1.54-.16-3 .9-3.78.9-.78 0-1.98-.88-3.25-.86-1.67.02-3.21.97-4.07 2.47-1.73 3-.44 7.45 1.24 9.89.82 1.19 1.8 2.53 3.08 2.48 1.23-.05 1.7-.8 3.19-.8 1.49 0 1.91.8 3.21.77 1.33-.02 2.17-1.21 2.98-2.41.94-1.38 1.33-2.72 1.35-2.79-.03-.01-2.6-1-2.62-3.96-.02-.01-.22 0-.22-.01M14.6 4.7c.68-.83 1.14-1.98 1.01-3.13-.98.04-2.17.65-2.88 1.48-.63.73-1.18 1.9-1.03 3.02 1.09.08 2.21-.55 2.9-1.37" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
