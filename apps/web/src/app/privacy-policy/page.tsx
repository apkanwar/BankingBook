import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";

export const metadata: Metadata = {
  title: "BankingBook — Privacy Policy",
  description:
    "Read the Privacy Policy for BankingBook, a zero-based budgeting app for web and mobile.",
};

export default function PrivacyPolicy() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center">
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
        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
          <h1 className="text-center text-4xl font-bold tracking-tight sm:text-5xl">
            BankingBook Privacy Policy
          </h1>
          <p className="mt-3 text-center text-sm text-gray-500">
            Last Updated: Jun 26, 2026
          </p>

          <div className="mt-8 space-y-7 text-base leading-relaxed text-gray-700">
            <p>
              BankingBook (&quot;we&quot;, &quot;our&quot;, &quot;the app&quot;)
              is a budgeting app for managing income, expenses, recurring bills,
              savings targets, and payment plans. We respect your privacy and
              are committed to protecting the information used to provide the
              app.
            </p>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Information We Collect
              </h2>
              <p>BankingBook may collect the following information:</p>
              <ul className="list-disc space-y-1 pl-6">
                <li>
                  Account information, such as your name, email address,
                  authentication identifier, account creation date, and basic
                  account metadata when you sign in with Google or Apple
                </li>
                <li>
                  Profile preferences, such as your default savings percentage,
                  auto-sweep setting, and selected profile avatar
                </li>
                <li>
                  Budget data you create or save, including categories,
                  expenses, recurring income and expense items, monthly savings
                  settings, payment plans, plan items, plan payments, merchant
                  rules, and notifications/read state
                </li>
                <li>
                  Imported transaction records that you choose to save after
                  importing or reviewing files such as CSV or OFX exports, or
                  screenshots of transactions
                </li>
              </ul>
              <p>
                BankingBook does not collect bank login credentials and does not
                connect to bank-linking APIs or external financial account APIs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                How We Use Information
              </h2>
              <p>
                We use information only to provide and improve BankingBook
                functionality:
              </p>
              <ul className="list-disc space-y-1 pl-6">
                <li>
                  Authenticate your account and keep you signed in across the
                  web and mobile apps
                </li>
                <li>
                  Save and sync your budgeting information between your devices
                </li>
                <li>
                  Calculate budgets, savings targets, recurring items, payment
                  plans, and monthly summaries
                </li>
                <li>
                  Support imports that you initiate and store the resulting
                  transaction records you choose to keep
                </li>
                <li>
                  Provide account support, troubleshoot issues, prevent abuse,
                  and maintain app security
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Third-Party Services
              </h2>
              <p>
                BankingBook uses the following third-party services to operate
                the app:
              </p>
              <ul className="list-disc space-y-1 pl-6">
                <li>Supabase (authentication and database storage)</li>
                <li>Sign in with Apple</li>
                <li>Google Sign-In</li>
              </ul>
              <p>
                These providers process information as needed to authenticate
                users and store app data. Their services are governed by their
                own privacy policies and terms.
              </p>
              <p>
                BankingBook does not use advertising networks, analytics
                providers, AI services, payment processors, or third-party
                financial data APIs in the current app.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Imported Financial Records
              </h2>
              <p>
                BankingBook may help you import transaction information from
                files you provide, such as CSV or OFX exports from your
                financial institution. The app uses those files only to help you
                review, categorize, and save transaction records.
              </p>
              <p>
                You can also import transactions from screenshots, such as your
                bank app or Apple Wallet or Google Wallet. The text in a
                screenshot is read on your device (in the app or your browser)
                and the image is never uploaded or stored by BankingBook. Only
                the transactions you choose to save are kept.
              </p>
              <p>
                BankingBook does not connect directly to your bank account, does
                not request your online banking password, and does not retrieve
                account data from banks or financial APIs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Data Sharing
              </h2>
              <p>
                We do not sell your personal information. We share information
                only with service providers used to operate BankingBook, such as
                Supabase, Apple Sign In, and Google Sign-In, and only as
                necessary to provide authentication, storage, synchronization,
                support, and security.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Data Storage and Security
              </h2>
              <p>
                BankingBook stores user-authenticated budget data in Supabase.
                We use reasonable safeguards, including authentication and
                database access controls, to protect your information and keep
                each user&apos;s app data separated. No method of transmission or
                storage is 100% secure.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Children&rsquo;s Privacy
              </h2>
              <p>
                BankingBook is not directed to children under 13. We do not
                knowingly collect personal information from children under 13. If
                you believe a child has provided personal information, please
                contact us so we can review and delete it where appropriate.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Your Choices
              </h2>
              <ul className="list-disc space-y-1 pl-6">
                <li>
                  You can edit or delete budget items, categories, payment plans,
                  and other app content where the app provides those controls.
                </li>
                <li>You can stop using BankingBook at any time.</li>
                <li>
                  You can request deletion of your account and associated app
                  data by contacting us at the email below.
                </li>
              </ul>
              <p>
                We may need to retain limited information where required for
                security, legal compliance, or legitimate operational purposes.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">
                Changes to This Policy
              </h2>
              <p>
                We may update this policy from time to time. The latest version
                will be posted on this page.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-2xl font-semibold text-gray-900">Contact</h2>
              <p>
                Email:{" "}
                <a
                  className="font-medium text-gray-900 underline underline-offset-4 hover:text-brand-dark"
                  href="mailto:atinderpaulk@rezpoint.xyz"
                >
                  atinderpaulk@rezpoint.xyz
                </a>
              </p>
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-gray-200 py-6 text-center text-sm text-black">
        <p>© {new Date().getFullYear()} RezPoint Inc.</p>
      </footer>
    </div>
  );
}
