import type { Metadata } from "next";
import { LegalLink, LegalPage, LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Delete Your Account",
  description:
    "How to permanently delete your BankingBook account and all of its data " +
    "from the iPhone, Android or web app.",
  path: "/delete-account",
});

// Public on purpose: Google Play requires a web page, reachable without
// signing in, that explains how to delete an account and its data.
export default function DeleteAccount() {
  return (
    <LegalPage title="Delete Your BankingBook Account">
      <p>
        You can permanently delete your BankingBook account, and all of the data
        in it, yourself at any time. Deletion takes effect immediately and
        can&apos;t be undone.
      </p>

      <LegalSection title="On iPhone or Android">
        <ol className="list-decimal space-y-1 pl-6">
          <li>Open BankingBook and sign in.</li>
          <li>Tap your profile picture to open your Profile.</li>
          <li>
            Tap <strong>Delete Account</strong>, then confirm with{" "}
            <strong>Delete My Account</strong>.
          </li>
        </ol>
      </LegalSection>

      <LegalSection title="On the web">
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            Sign in at <LegalLink href="/login">bankingbook.app</LegalLink>.
          </li>
          <li>Open your Profile.</li>
          <li>
            Click <strong>Delete Account</strong> and confirm.
          </li>
        </ol>
      </LegalSection>

      <LegalSection title="What Gets Deleted">
        <p>
          Your account and everything stored with it: income, expenses,
          categories, recurring bills, savings goals, payment plans,
          investment accounts and contributions, notifications, your birthday,
          and your settings. Copies may remain in our providers&apos; encrypted
          backups for a limited period until those backups expire.
        </p>
        <p>
          Deleting your BankingBook account does not delete your Google or
          Apple account. To also remove BankingBook&apos;s access there, sign in
          to your Google or Apple account settings and remove BankingBook from
          the apps that use your sign-in.
        </p>
      </LegalSection>

      <LegalSection title="Can't Sign In?">
        <p>
          Email us from the address you use with BankingBook at{" "}
          <LegalLink href={`mailto:${CONTACT_EMAIL}?subject=Delete%20my%20BankingBook%20account`}>
            {CONTACT_EMAIL}
          </LegalLink>{" "}
          and we will delete your account and its data within 30 days.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
