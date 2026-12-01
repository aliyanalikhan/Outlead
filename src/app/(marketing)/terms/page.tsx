import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT, LegalPage, Placeholder, PostalAddress, type LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Terms of Service" };

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    heading: "Who we are",
    body: (
      <>
        <p>
          Outlead is operated by Design Khan (&quot;we&quot;, &quot;us&quot;). These terms are the agreement
          between us and the business that uses Outlead (&quot;you&quot;).
        </p>
        <p>
          Contact: {CONTACT}. Address: <PostalAddress />
        </p>
      </>
    ),
  },
  {
    id: "service",
    heading: "The service",
    body: (
      <p>
        Outlead helps you find B2B leads, add contact details to them, and send AI-written outreach emails
        from managed sending infrastructure. You handle the replies. Features may change as the product
        develops.
      </p>
    ),
  },
  {
    id: "accounts",
    heading: "Accounts and eligibility",
    body: (
      <ul>
        <li>Outlead is for business use only. You must be at least 18 years old.</li>
        <li>You must give accurate account details and keep them up to date.</li>
        <li>Each login is for one person. Keep your password private and tell us about any misuse.</li>
        <li>You are responsible for what happens under your account.</li>
      </ul>
    ),
  },
  {
    id: "billing",
    heading: "Pay as you go and usage credits",
    body: (
      <>
        <p>
          Searches, lookups and emails are paid for as you go with usage credits. Any platform fee is agreed with you separately
          and is not charged through Outlead. Paddle sells credits to you as merchant of record, and
          Paddle&apos;s buyer terms apply to that payment.
        </p>
        <p>Usage credits are non-refundable once purchased.</p>
        <p>
          If a payment is refunded or charged back, the matching credits are removed from your account.
        </p>
        <p>
          Usage credits only pay for Outlead features. They have no cash value and cannot be transferred to
          anyone else. Rights you have under mandatory law are not affected.
        </p>
      </>
    ),
  },
  {
    id: "your-responsibilities",
    heading: "Your responsibilities",
    body: (
      <ul>
        <li>You decide whom to contact and what your campaigns say, including text the AI drafts for you.</li>
        <li>You must have a lawful basis for your outreach.</li>
        <li>
          You must follow the laws that apply to you and your recipients, including CAN-SPAM, GDPR and UK
          GDPR, and PECR.
        </li>
        <li>You must honour opt-outs and do-not-contact requests.</li>
      </ul>
    ),
  },
  {
    id: "acceptable-use",
    heading: "Acceptable use",
    body: (
      <p>
        The <Link href="/acceptable-use">Acceptable Use Policy</Link> is part of these terms. If you break
        it, we may suspend your account immediately.
      </p>
    ),
  },
  {
    id: "data",
    heading: "Lead data and results",
    body: (
      <>
        <p>
          Lead and company data comes from third parties and is provided as it is. We do not promise that it
          is accurate, complete or current. Check it before you rely on it.
        </p>
        <p>We do not guarantee that emails will be delivered, or that you will get replies or any result.</p>
      </>
    ),
  },
  {
    id: "ip",
    heading: "Intellectual property",
    body: (
      <p>
        We and our licensors own Outlead. You keep your rights in the content you give us, and you let us use
        it to run the service for you. You may use the outreach text Outlead drafts for your own business.
      </p>
    ),
  },
  {
    id: "third-parties",
    heading: "Third-party services",
    body: (
      <p>
        Outlead relies on other companies, such as hosting, payment, data and email providers. Their outages
        or changes can affect the service.
      </p>
    ),
  },
  {
    id: "termination",
    heading: "Suspension and termination",
    body: (
      <p>
        You can stop using Outlead at any time. We may suspend or close an account that breaks these terms,
        puts the service or other people at risk, or has unpaid charges.
      </p>
    ),
  },
  {
    id: "disclaimers",
    heading: "Disclaimers",
    body: (
      <p>
        To the extent the law allows, Outlead is provided &quot;as is&quot; and &quot;as available&quot;,
        without warranties of any kind.
      </p>
    ),
  },
  {
    id: "liability",
    heading: "Limitation of liability",
    body: (
      <p>
        To the extent the law allows, we are not liable for indirect or consequential loss, or for lost
        profit, revenue, data or goodwill. Our total liability for any claim is limited to what you paid us in
        the 12 months before the event that caused it. Nothing limits liability that cannot be limited by law.
      </p>
    ),
  },
  {
    id: "indemnity",
    heading: "Indemnity",
    body: (
      <p>
        You will cover the claims, losses and costs we suffer because of your campaigns, your content, or your
        breach of these terms or the law.
      </p>
    ),
  },
  {
    id: "changes",
    heading: "Changes to these terms",
    body: (
      <p>
        We may update these terms. The version shown at the top identifies the text you accepted when you
        created your account. We will tell you about important changes.
      </p>
    ),
  },
  {
    id: "law",
    heading: "Governing law and contact",
    body: (
      <>
        <p>
          Governing law: <Placeholder>Governing law to be confirmed</Placeholder>
        </p>
        <p>Questions about these terms: {CONTACT}.</p>
      </>
    ),
  },
];

export default function TermsPage() {
  return <LegalPage title="Terms of Service" sections={sections} />;
}
