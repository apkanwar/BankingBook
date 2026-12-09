import type { Metadata } from "next";
import { LegalLink, LegalPage, LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy",
  description:
    "How BankingBook collects, uses, stores and deletes your information - " +
    "no bank logins, no ads, no tracking.",
  path: "/privacy-policy",
});

// Keep this page in step with what the app actually does: every data
// category, service provider and storage location below was checked against
// the code and database on the date shown. Update it with each new feature
// that collects data or adds a provider (e.g. payments).
export default function PrivacyPolicy() {
  return (
    <LegalPage title="BankingBook Privacy Policy" updated="Dec 9, 2026">
      <p>
        BankingBook (&quot;we&quot;, &quot;our&quot;, &quot;the app&quot;) is
        a budgeting app for managing income, expenses, recurring bills, savings
        targets, payment plans and investment contributions, operated by
        RezPoint Inc. in Canada. This policy explains what information we
        collect, why, where it is stored, and the choices you have.
      </p>

      <LegalSection title="Information We Collect">
        <p>BankingBook collects only what it needs to run your budget:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Account information</strong> from Sign in with Google or
            Sign in with Apple: your name, email address, an account
            identifier, and the date your account was created. We never see or
            store a password.
          </li>
          <li>
            <strong>Display name (optional)</strong>: a name you choose to show
            to people you share your banking book with, in place of your
            Google or Apple name.
          </li>
          <li>
            <strong>Budget data you enter</strong>: income, expenses,
            categories, recurring bills, monthly and yearly savings goals,
            payment plans with their items and payments, merchant rules, quick
            actions, saved searches, and in-app notifications.
          </li>
          <li>
            <strong>Investment tracking you enter</strong>: the accounts you
            add (such as a TFSA or FHSA), the contributions and withdrawals you
            record, and your tracking settings. We do not connect to or see
            your actual investment accounts.
          </li>
          <li>
            <strong>Birthday (optional)</strong>: used only to estimate your
            TFSA contribution room, which depends on the year you turned 18.
            You can leave it blank.
          </li>
          <li>
            <strong>Preferences</strong>: your profile avatar and notification
            settings.
          </li>
          <li>
            <strong>Imported transactions you choose to keep</strong> from CSV
            or OFX files or from screenshots (see below).
          </li>
          <li>
            <strong>Sharing details</strong>, if you share your banking book:
            the email addresses you invite, which parts of your book each
            person can see, and whether they accepted (see below).
          </li>
        </ul>
        <p>
          BankingBook does not collect bank login credentials, does not connect
          to bank-linking or financial data APIs, and does not collect your
          location, contacts, or device advertising identifiers.
        </p>
      </LegalSection>

      <LegalSection title="How We Use Information">
        <p>We use your information only to provide BankingBook:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Sign you in and keep you signed in on the web and mobile apps</li>
          <li>Save your budget and sync it between your devices</li>
          <li>
            Calculate budgets, savings targets, recurring items, payment plans,
            contribution room estimates, and monthly and yearly summaries
          </li>
          <li>Run the imports you start and keep the records you choose</li>
          <li>
            Show the parts of your banking book you choose to share to the
            people you invite, and email them their invitation
          </li>
          <li>
            Provide support, troubleshoot problems, prevent abuse, and keep the
            service secure
          </li>
        </ul>
        <p>
          We do not sell your information, use it for advertising, or build
          marketing profiles.
        </p>
      </LegalSection>

      <LegalSection title="Imported Financial Records and Screenshots">
        <p>
          You can import transactions from files you export from your bank,
          such as CSV or OFX files. The app uses those files only to help you
          review, categorize and save transactions.
        </p>
        <p>
          You can also import transactions from screenshots, such as your bank
          app or Apple Wallet or Google Wallet. The text in a screenshot is
          read on your device (in the app or your browser); the image is never
          uploaded to or stored by BankingBook. Only the transactions you
          choose to save are kept. On the web, your browser downloads the
          text-recognition language file from a public content network
          (jsDelivr), which sees the request like any other website visit but
          never receives your screenshot.
        </p>
      </LegalSection>

      <LegalSection title="Sharing Your Banking Book">
        <p>
          You can invite people, such as a partner, family member or advisor,
          to view parts of your banking book. You choose what each person can
          see: your payment plans (all or chosen ones), your expenses, and your
          investments. People you invite can only look; they can&apos;t add,
          change or delete anything. Income, budgets and your other data are
          never shared.
        </p>
        <p>When you share your book:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            We store the email address you invite and the parts you chose, so
            the invite can be matched to that person when they sign in, even
            if they don&apos;t have an account yet.
          </li>
          <li>
            We send one email to that address telling them who invited them
            and what they can see. We don&apos;t use their address for
            anything else and don&apos;t send them marketing.
          </li>
          <li>
            People you share with see your display name (or your Google or
            Apple name) and your profile avatar, and you see theirs once they
            have a BankingBook account.
          </li>
        </ul>
        <p>
          Only invite people who expect to hear from you. You can change what
          someone sees or remove them at any time, and anyone can leave a
          book shared with them; access ends straight away. Deleting either
          account deletes its invitations and shares. Anything a person saw
          or copied while they had access is outside our control.
        </p>
      </LegalSection>

      <LegalSection title="Reminders and Notifications">
        <p>
          Bill and trip reminders on your phone are scheduled on your device by
          the app. We do not collect push-notification tokens or send push
          notifications from a server. In-app notifications, including
          sharing invitations, are stored with your account so they appear on
          every device. The only emails BankingBook sends are sharing
          invitations.
        </p>
      </LegalSection>

      <LegalSection title="Cookies and Local Storage">
        <p>
          The website uses only the cookies needed to keep you signed in. It
          also saves a few display choices in your browser (for example,
          dismissing a savings suggestion). BankingBook does not use
          advertising, analytics or tracking cookies, pixels, or SDKs on the
          web or in the mobile apps.
        </p>
      </LegalSection>

      <LegalSection title="Service Providers">
        <p>We use these providers to run BankingBook:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Supabase</strong> - account sign-in and the database that
            stores your budget data
          </li>
          <li>
            <strong>Vercel</strong> - hosts the website and processes standard
            web request information such as IP address and browser type
          </li>
          <li>
            <strong>Google and Apple</strong> - Sign in with Google and Sign in
            with Apple
          </li>
          <li>
            <strong>Namecheap (Private Email)</strong> - sends sharing
            invitation emails
          </li>
          <li>
            <strong>Apple App Store and Google Drive</strong> - distribute the
            iPhone and Android apps when you download them
          </li>
        </ul>
        <p>
          These providers process information only as needed to provide their
          service to us, under their own terms and privacy policies. BankingBook
          does not currently use advertising networks, analytics providers, AI
          services, payment processors, or third-party financial data APIs.
        </p>
      </LegalSection>

      <LegalSection title="Where Your Information Is Stored">
        <p>
          Your account and budget data are stored by Supabase on servers in the
          United States, and the website is served by Vercel, which may process
          requests outside Canada. Sharing invitation emails are sent through
          Namecheap&apos;s email service, which may also process them outside
          Canada. While your information is outside Canada, it
          is subject to the laws of the country where it is held and may be
          accessible to that country&apos;s courts, law enforcement, and
          national security authorities.
        </p>
      </LegalSection>

      <LegalSection title="Data Security">
        <p>
          Your data is sent over encrypted connections (HTTPS). Every database
          table enforces row-level security so that each account can read and
          change only its own records, and people you share your book with can
          only read the parts you chose. Sign-in is handled by Google or Apple,
          so BankingBook never stores passwords. No method of transmission or
          storage is 100% secure, but we work to protect your information and
          will notify you and the appropriate authorities of a breach where
          the law requires it.
        </p>
      </LegalSection>

      <LegalSection title="How Long We Keep Information">
        <p>
          We keep your information for as long as your account is open. When
          you delete your account, your account and all of its budget,
          investment, sharing and settings data are deleted from our database
          immediately, and anyone you shared with loses access. Copies may remain in our providers&apos; encrypted
          backups for a limited period until those backups expire, and we may
          keep limited information where the law requires it.
        </p>
      </LegalSection>

      <LegalSection title="Your Rights and Choices" id="your-rights">
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Access and correction</strong>: you can see and edit your
            data in the app at any time, or ask us for a copy of the personal
            information we hold about you.
          </li>
          <li>
            <strong>Deletion</strong>: you can delete your account and all of
            its data from inside the app on iPhone, Android or the web. See{" "}
            <LegalLink href="/delete-account">how to delete your account</LegalLink>
            .
          </li>
          <li>
            <strong>Withdrawing consent</strong>: you can stop using
            BankingBook at any time and delete your account. Optional
            information, such as your birthday or display name, can be removed
            in the app, and you can stop sharing your book at any time.
          </li>
          <li>
            <strong>Complaints</strong>: if you have a concern, contact us
            first. You can also contact the{" "}
            <LegalLink href="https://www.priv.gc.ca/">
              Office of the Privacy Commissioner of Canada
            </LegalLink>
            .
          </li>
        </ul>
        <p>
          We respond to privacy requests within 30 days.
        </p>
      </LegalSection>

      <LegalSection title="Children's Privacy">
        <p>
          BankingBook is not directed to children under 13, and we do not
          knowingly collect personal information from them. If you believe a
          child has given us personal information, contact us so we can review
          and delete it.
        </p>
      </LegalSection>

      <LegalSection title="Changes to This Policy">
        <p>
          We may update this policy as BankingBook changes, for example if we
          add paid plans. The latest version is always on this page with its
          &quot;Last Updated&quot; date.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Privacy questions and requests: RezPoint Inc.,{" "}
          <LegalLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</LegalLink>
        </p>
      </LegalSection>
    </LegalPage>
  );
}
