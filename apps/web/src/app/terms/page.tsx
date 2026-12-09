import type { Metadata } from "next";
import { LegalLink, LegalPage, LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms of Service",
  description:
    "The terms for using BankingBook, a zero-based budgeting app for " +
    "Canadians on the web, iPhone and Android.",
  path: "/terms",
});

// LEGAL REVIEW: drafted from the app's actual behaviour as of the date below,
// not by a lawyer. Have a qualified Ontario lawyer review it (enforceability,
// liability limits, consumer-protection carve-outs) before relying on it, and
// before paid plans launch (add pricing, billing, renewal, refunds, taxes).
export default function Terms() {
  return (
    <LegalPage title="BankingBook Terms of Service" updated="Dec 9, 2026">
      <p>
        These terms are an agreement between you and RezPoint Inc.
        (&quot;we&quot;, &quot;us&quot;) for your use of BankingBook on the web,
        iPhone and Android (the &quot;app&quot;). By creating an account or
        using the app, you agree to these terms and to our{" "}
        <LegalLink href="/privacy-policy">Privacy Policy</LegalLink>. If you
        don&apos;t agree, please don&apos;t use BankingBook.
      </p>

      <LegalSection title="Who Can Use BankingBook">
        <p>
          You must be at least 13 years old to use BankingBook. If you are under
          the age of majority where you live, you may use it only with the
          permission of a parent or guardian who agrees to these terms for you.
        </p>
      </LegalSection>

      <LegalSection title="Your Account">
        <p>
          You sign in with Google or Apple, and you are responsible for keeping
          that account secure and for activity in BankingBook under it. Tell us
          promptly if you believe someone else has accessed your account. You
          can delete your account at any time from inside the app (see{" "}
          <LegalLink href="/delete-account">Delete Account</LegalLink>).
        </p>
      </LegalSection>

      <LegalSection title="Not Financial Advice">
        <p>
          BankingBook is a budgeting tool. Its budgets, savings suggestions,
          payment-plan schedules, and TFSA and FHSA contribution room figures
          are estimates calculated from the information you enter and from
          published limits. They are not financial, tax, investment, or legal
          advice.
        </p>
        <p>
          Contribution room in particular is an estimate. Your CRA My Account
          is the authoritative source for your actual TFSA and FHSA room, and
          over-contributions can lead to penalties from the Canada Revenue
          Agency. Check with CRA or a qualified professional before making
          financial decisions.
        </p>
      </LegalSection>

      <LegalSection title="Your Data">
        <p>
          The budget data you enter belongs to you. You give us permission to
          store, process and display it only to provide the app to you, as
          described in our Privacy Policy. You are responsible for the accuracy
          of the information you enter and import.
        </p>
      </LegalSection>

      <LegalSection title="Sharing Your Banking Book">
        <p>
          You can invite other people to view parts of your banking book. You
          decide what they can see, and you can change it or remove them at
          any time. You are responsible for who you invite: only invite people
          you know who expect to hear from you, and only share information
          you are entitled to share.
        </p>
        <p>
          If someone shares their book with you, you can view only what they
          chose to share, and only for as long as they keep sharing it. Use it
          only for the reason it was shared with you and respect their
          privacy. Shared books are view-only, and we are not responsible for
          what people do with information shared with them.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable Use">
        <p>You agree not to:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>use BankingBook for anything unlawful or fraudulent;</li>
          <li>
            send sharing invitations to people who don&apos;t expect them, or
            use invitations to spam or harass anyone;
          </li>
          <li>
            try to access another person&apos;s account or data, or get around
            the app&apos;s security or access controls;
          </li>
          <li>
            interfere with or overload the service, or use automated means to
            access it other than through the apps we provide;
          </li>
          <li>
            copy, resell, or reverse engineer the app, except where the law
            allows it.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Our Intellectual Property">
        <p>
          The app, its design, logos, and the BankingBook name belong to
          RezPoint Inc. We give you a personal, non-transferable licence to use
          the app under these terms. These terms don&apos;t give you any other
          rights to our intellectual property.
        </p>
      </LegalSection>

      <LegalSection title="Price">
        <p>
          BankingBook is currently free to use. If we introduce paid features,
          we will show the price, billing period, and any renewal and
          cancellation terms before you buy, and nothing will be charged
          without your agreement.
        </p>
      </LegalSection>

      <LegalSection title="Availability and Changes to the App">
        <p>
          We work to keep BankingBook available and accurate, but we may
          change, add, or remove features, and the app may sometimes be
          unavailable for maintenance or reasons outside our control.
        </p>
      </LegalSection>

      <LegalSection title="Disclaimer">
        <p>
          To the extent permitted by law, BankingBook is provided &quot;as
          is&quot; and &quot;as available&quot;, without warranties of any
          kind, including that it will be error-free or that its calculations
          will meet your particular needs. Nothing in these terms limits any
          rights you have under consumer protection laws that cannot be waived.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of Liability">
        <p>
          To the extent permitted by law, RezPoint Inc. is not liable for
          indirect, incidental, special, or consequential losses, or for
          financial decisions you make based on the app, including tax
          penalties from contributions made using the app&apos;s estimates. Our
          total liability for any claim relating to BankingBook is limited to
          the amount you paid us for the app in the 12 months before the claim,
          or CAD $50 if you paid nothing.
        </p>
      </LegalSection>

      <LegalSection title="Ending Your Use">
        <p>
          You can stop using BankingBook and delete your account at any time.
          We may suspend or close an account that breaks these terms or puts
          the service or other users at risk. If we stop offering BankingBook,
          we will give reasonable notice where we can.
        </p>
      </LegalSection>

      <LegalSection title="Changes to These Terms">
        <p>
          We may update these terms. The current version is always on this
          page with its &quot;Last Updated&quot; date. If you keep using
          BankingBook after a change takes effect, the updated terms apply.
        </p>
      </LegalSection>

      <LegalSection title="Governing Law">
        <p>
          These terms are governed by the laws of the Province of Ontario and
          the federal laws of Canada that apply there. This does not take away
          any protection you have under the consumer protection laws of the
          province or territory where you live.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          RezPoint Inc.,{" "}
          <LegalLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</LegalLink>
        </p>
      </LegalSection>
    </LegalPage>
  );
}
