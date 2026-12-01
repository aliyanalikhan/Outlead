import type { Metadata } from "next";
import { CONTACT, LegalPage, PostalAddress, type LegalSection } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Acceptable Use Policy" };

const sections: LegalSection[] = [
  {
    id: "purpose",
    heading: "Purpose",
    body: (
      <p>
        This policy keeps outreach sent with Outlead relevant, honest and lawful. It applies to everyone who
        uses Outlead.
      </p>
    ),
  },
  {
    id: "banned",
    heading: "What is not allowed",
    body: (
      <ul>
        <li>Spam, including messages to purchased or scraped email lists.</li>
        <li>
          Illegal or high-risk offers: gambling, adult content, crypto schemes, weapons, drugs and deceptive
          financial offers.
        </li>
        <li>Impersonation and phishing.</li>
        <li>Ignoring opt-outs or do-not-contact requests.</li>
        <li>Misleading sender names or subject lines.</li>
      </ul>
    ),
  },
  {
    id: "required",
    heading: "What you must do",
    body: (
      <ul>
        <li>Say honestly who you are and who the message is from.</li>
        <li>Act on opt-out requests promptly.</li>
        <li>Send B2B outreach that is relevant to the person&apos;s role.</li>
        <li>Keep your do-not-contact list up to date.</li>
      </ul>
    ),
  },
  {
    id: "enforcement",
    heading: "Enforcement",
    body: <p>If you violate this policy, we may suspend your account immediately.</p>,
  },
  {
    id: "report",
    heading: "Report abuse",
    body: (
      <p>
        Email {CONTACT}. Design Khan, <PostalAddress />
      </p>
    ),
  },
];

export default function AcceptableUsePage() {
  return <LegalPage title="Acceptable Use Policy" sections={sections} />;
}
