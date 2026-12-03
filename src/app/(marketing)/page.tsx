import { ChartColumn, Check, Inbox, Quote, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LINK } from "@/components/auth/auth-ui";
import { DemoForm } from "@/components/marketing/demo-form";
import { HeroVisual } from "@/components/marketing/hero-visual";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";

const STEPS = [
  ["Enter your domain", "Tell Outlead your website. The AI reads it to understand your offer and who it's for."],
  [
    "AI finds leads and writes emails",
    "Outlead searches hundreds of millions of B2B contacts for people who fit, then drafts a personal first email for each one.",
  ],
  [
    "Get replies and meetings",
    "Replies land in one inbox. Interested leads are flagged so you can follow up and book the call.",
  ],
];

const FEATURES = [
  {
    icon: Search,
    title: "Lead search and enrichment",
    body: "Describe your ideal customer in plain English or use filters. Find companies, decision makers, emails and phone numbers.",
  },
  {
    icon: Sparkles,
    title: "AI campaigns",
    body: "The AI drafts your targeting and a personal first email for every lead. Review it, adjust it, then start sending.",
  },
  {
    icon: Inbox,
    title: "Unified inbox and hot leads",
    body: "Every reply from every campaign in one place, with interested leads flagged for quick follow-up.",
  },
  {
    icon: ChartColumn,
    title: "Analytics",
    body: "See emails sent, replies, reply rate and credit spend for each campaign.",
  },
];

const FAQ: [string, ReactNode][] = [
  [
    "How do credits work?",
    "Outlead is pay as you go: you buy usage credits, and searches, email and phone lookups and sent emails use them. Credits are non-refundable once purchased.",
  ],
  [
    "Will my emails land in the inbox?",
    "Outlead sends from managed sending infrastructure with daily limits that protect your reputation. No tool can guarantee inbox placement; results depend on your offer and targeting.",
  ],
  [
    "Where does the lead data come from?",
    "Outlead works with a B2B data partner covering hundreds of millions of contacts and companies. Every lead shows the person's role and company, so you can check fit before you reach out.",
  ],
  [
    "Is this compliant with GDPR and CAN-SPAM?",
    <>
      Outlead is built for legitimate B2B outreach. Every account must follow our{" "}
      <Link href="/acceptable-use" className={LINK}>
        Acceptable Use Policy
      </Link>
      , honor opt-out requests and respect do-not-contact lists. Our{" "}
      <Link href="/privacy" className={LINK}>
        Privacy Policy
      </Link>{" "}
      explains how we handle personal data.
    </>,
  ],
  [
    "How do I pay?",
    "Buy usage credits when you need them. Any platform fee is agreed with you separately.",
  ],
];

const CONTAINER = "mx-auto max-w-[1120px] px-4 sm:px-6";
const SECTION = "py-16 md:py-24";

function Heading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="mb-12 text-center">
      <p className="mb-2 text-sm font-semibold text-primary">{eyebrow}</p>
      <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
    </div>
  );
}

export default function LandingPage() {
  return (
    <>
      <section className={SECTION}>
        <div className={`${CONTAINER} flex flex-col items-center text-center`}>
          <p className="mb-4 rounded-full bg-sidebar-accent px-3 py-1 text-sm font-semibold text-primary">
            AI outbound for B2B teams
          </p>
          <h1 className="max-w-[820px] text-[40px] leading-[44px] font-semibold tracking-[-0.02em] sm:text-[56px] sm:leading-[60px] sm:tracking-[-0.03em]">
            Turn your website into booked meetings
          </h1>
          <p className="mt-4 max-w-[560px] text-base text-muted-foreground">
            Outlead learns what you sell, finds the decision makers who should buy it, and writes a personal
            cold email to each one. You just handle the replies.
          </p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button asChild>
              <a href="#demo">Book a demo</a>
            </Button>
            <Button asChild variant="outline">
              <Link href="/signup">Sign up</Link>
            </Button>
          </div>
          <div className="mt-12 w-full">
            <HeroVisual />
          </div>
        </div>
      </section>

      <section id="how" className={`${SECTION} bg-sidebar`}>
        <div className={CONTAINER}>
          <Heading eyebrow="How it works" title="From domain to meetings in three steps" />
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="rounded-[12px] border bg-card p-6">
                <span className="mb-4 flex size-8 items-center justify-center rounded-full bg-sidebar-accent font-mono text-sm font-semibold text-primary">
                  {i + 1}
                </span>
                <h3 className="mb-2 text-base font-semibold">{title}</h3>
                <p className="text-base text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className={SECTION}>
        <div className={CONTAINER}>
          <Heading eyebrow="Features" title="Everything outbound needs, in one place" />
          <ul className="grid gap-6 md:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-[12px] border bg-card p-6">
                <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-sidebar-accent text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mb-2 text-base font-semibold">{title}</h3>
                <p className="text-base text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="demo" className={`${SECTION} bg-sidebar`}>
        <div className={`${CONTAINER} flex flex-col gap-12 lg:flex-row lg:items-start`}>
          <div className="flex-1">
            <p className="mb-2 text-sm font-semibold text-primary">Book a demo</p>
            <h2 className="text-2xl leading-[30px] font-semibold">See Outlead work on your market</h2>
            <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
              Tell us a little about your company. We&apos;ll show you the leads Outlead finds for you and the
              emails it would send.
            </p>
            <ul className="mt-6 flex flex-col gap-2">
              {[
                "A live walkthrough using your own domain",
                "Straight answers on credits, sending and data",
                "No commitment",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2 text-base">
                  <Check className="size-4 shrink-0 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex w-full justify-center lg:w-[480px]">
            <DemoForm />
          </div>
        </div>
      </section>

      <section id="faq" className={SECTION}>
        <div className={CONTAINER}>
          <Heading eyebrow="FAQ" title="Questions, answered" />
          <Accordion type="single" collapsible className="mx-auto max-w-[768px] rounded-[12px] border bg-card px-6">
            {FAQ.map(([question, answer]) => (
              <AccordionItem key={question} value={question}>
                <AccordionTrigger className="text-base font-semibold">{question}</AccordionTrigger>
                <AccordionContent className="text-base text-muted-foreground">{answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section id="stories" className={`${SECTION} border-t`}>
        <div className={CONTAINER}>
          <div className="mb-12 flex flex-wrap items-center justify-center gap-3">
            <h2 className="text-2xl leading-[30px] font-semibold">What customers say</h2>
            <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold text-muted-foreground">
              Coming soon
            </span>
          </div>
          <ul className="grid gap-6 lg:grid-cols-3">
            {[1, 2, 3].map((card) => (
              <li key={card} className="rounded-[12px] border border-dashed border-input bg-sidebar p-6">
                <Quote className="mb-4 size-5 text-muted-foreground" aria-hidden />
                <h3 className="mb-2 text-base font-semibold">Customer story coming soon</h3>
                <p className="text-base text-muted-foreground">
                  We&apos;ll share real results here once customers agree to be featured.
                </p>
              </li>
            ))}
          </ul>
          <ul className="mt-8 flex flex-wrap justify-center gap-4">
            {[1, 2, 3, 4, 5].map((slot) => (
              <li
                key={slot}
                className="flex h-10 w-[120px] items-center justify-center rounded-lg border border-dashed border-input text-sm text-muted-foreground"
              >
                Logo
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
