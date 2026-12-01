import type { Metadata } from "next";
import { CONTACT, LegalPage, PostalAddress, type LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Privacy Policy" };

const sections: LegalSection[] = [
  {
    id: "controller",
    heading: "Who is responsible",
    body: (
      <>
        <p>
          Outlead is operated by Design Khan, which is the controller of your account data.
        </p>
        <p>
          Contact: {CONTACT}. Address: <PostalAddress />
        </p>
      </>
    ),
  },
  {
    id: "collect",
    heading: "Data we collect",
    body: (
      <ul>
        <li>Account details: your name, company, email address and a hashed form of your password.</li>
        <li>A record of the terms version you accepted and when.</li>
        <li>Session and security logs, such as IP address and browser details.</li>
        <li>Billing records. Paddle handles your payment details.</li>
        <li>What you send in the &quot;Book a demo&quot; form.</li>
      </ul>
    ),
  },
  {
    id: "prospects",
    heading: "Business contact data",
    body: (
      <>
        <p>
          Customers use Outlead to find and contact business people. That data can include a name, job title,
          employer, business email address and phone number. It comes from a third-party B2B data partner and
          from what customers upload.
        </p>
        <p>The customer decides whom to contact and is responsible for having a lawful reason to do so.</p>
      </>
    ),
  },
  {
    id: "purposes",
    heading: "Why we use data",
    body: (
      <ul>
        <li>To provide your account and the service: performance of our contract with you.</li>
        <li>To keep the service secure, prevent abuse and improve it: our legitimate interests.</li>
        <li>To answer demo requests and support questions: our legitimate interests.</li>
        <li>To keep accounting and legal records: legal obligations.</li>
      </ul>
    ),
  },
  {
    id: "providers",
    heading: "Who we share it with",
    body: (
      <p>
        We use service providers for hosting, database, email delivery, payments and B2B data. They process
        data to provide their service. We may also disclose data when the law requires it. We do not sell your
        account data.
      </p>
    ),
  },
  {
    id: "transfers",
    heading: "International transfers",
    body: (
      <p>
        Some providers process data outside the UK and European Economic Area. Where they do, we rely on
        standard contractual clauses or another lawful transfer mechanism.
      </p>
    ),
  },
  {
    id: "retention",
    heading: "How long we keep it",
    body: (
      <p>
        We keep account data while your account is open, and afterwards only as long as needed for legal,
        accounting, security and dispute reasons.
      </p>
    ),
  },
  {
    id: "security",
    heading: "Security",
    body: (
      <p>
        We protect data with measures such as encrypted connections, hashed passwords and restricted access.
        No system is perfectly secure.
      </p>
    ),
  },
  {
    id: "rights",
    heading: "Your rights (EU and UK)",
    body: (
      <>
        <p>
          You can ask to access, correct or erase your data, to restrict or object to its use, and to receive
          it in a portable form. Email {CONTACT}.
        </p>
        <p>You can also complain to your data protection supervisory authority.</p>
      </>
    ),
  },
  {
    id: "opt-out",
    heading: "If you were contacted through Outlead",
    body: (
      <p>
        You can opt out of further messages or ask for your data to be erased. Email {CONTACT} and include the
        address that received the message.
      </p>
    ),
  },
  {
    id: "cookies",
    heading: "Cookies",
    body: (
      <p>
        We set one strictly necessary cookie that keeps you signed in. We do not use tracking or advertising
        cookies.
      </p>
    ),
  },
  {
    id: "children-changes",
    heading: "Children, changes and contact",
    body: (
      <>
        <p>Outlead is not directed at children.</p>
        <p>
          We may update this policy; the version and date at the top show the current text. Questions:{" "}
          {CONTACT}.
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" sections={sections} />;
}
