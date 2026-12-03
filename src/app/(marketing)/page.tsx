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

const PAD = "px-4 py-16 sm:px-8 md:py-24";
const EYEBROW = "font-mono text-xs tracking-[0.06em] uppercase";
const H2 = "mt-5 text-4xl leading-[1.02] font-medium tracking-[-0.045em] md:text-[64px]";
const PILL = "h-auto rounded-full px-7 py-3.5 text-base";

// Illustrations of the three steps, with made-up sample values.
const STEP_CARDS = [
  ["Your website", "yourcompany.com", ["Offer understood", "Ideal customer drafted", "Campaigns suggested"]],
  ["Lead and first email", "Sample data", ["Alex M. · Head of Sales", "Subject: A quick idea for Example Co", "Waiting for your review"]],
  ["Inbox", "Sample data", ["“Can you do Tuesday?”", "Flagged as a hot lead", "You reply and book the call"]],
] as const;

export default async function LandingPage() {
  // Locally the design file is shown word for word; builds keep this page, which claims nothing unconfirmed.
  if (process.env.NODE_ENV === "development") {
    const { LandingExact } = await import("@/components/landing-exact/landing-exact");
    return <LandingExact />;
  }
  return (
    <div className="mx-auto max-w-[1320px] min-[1320px]:border-x">
      <section className="px-4 pt-16 sm:px-8 md:pt-24">
        <p className={`${EYEBROW} text-muted-foreground`}>AI outbound for B2B teams</p>
        <h1 className="mt-8 text-[44px] leading-[44px] font-medium tracking-[-0.05em] text-balance md:text-[clamp(72px,9vw,128px)] md:leading-[0.94]">
          Turn your website into booked meetings
        </h1>
        <div className="mt-10 grid gap-8 md:mt-14 md:grid-cols-2 md:items-end md:gap-12">
          <p className="max-w-[520px] text-lg leading-relaxed text-muted-foreground md:text-[21px]">
            Outlead learns what you sell, finds the decision makers who should buy it, and writes a personal
            cold email to each one. You just handle the replies.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
            <Button asChild className={`${PILL} bg-foreground text-background hover:bg-foreground/85`}>
              <a href="#demo">Book a demo →</a>
            </Button>
            <Button asChild variant="outline" className={`${PILL} border-foreground`}>
              <Link href="/signup">Sign up</Link>
            </Button>
          </div>
        </div>
        <div className="mt-14 md:mt-[72px]">
          <HeroVisual />
        </div>
      </section>

      <section id="how" className="border-t">
        <div className="grid border-b md:grid-cols-2">
          <div className={PAD}>
            <p className={`${EYEBROW} text-muted-foreground`}>01 — How it works</p>
            <h2 className={H2}>From domain to meetings in three steps</h2>
          </div>
          <div className={`${PAD} flex items-end md:border-l`}>
            <p className="max-w-[460px] text-lg leading-relaxed text-muted-foreground">
              You give Outlead your website. It does the research and the writing, and you stay in control of what
              gets sent.
            </p>
          </div>
        </div>
        <ol>
          {STEPS.map(([title, body], i) => {
            const [head, tag, rows] = STEP_CARDS[i];
            return (
              <li key={title} className="grid border-b last:border-b-0 md:grid-cols-2">
                <div className="flex flex-col gap-4 px-4 py-12 sm:px-8">
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  <h3 className="text-3xl leading-tight font-medium tracking-[-0.035em] md:text-[38px]">{title}</h3>
                  <p className="max-w-[440px] text-[17px] leading-relaxed text-muted-foreground">{body}</p>
                </div>
                <div className="bg-sidebar px-4 py-10 sm:px-8 md:border-l" aria-hidden>
                  <div className="overflow-hidden rounded-[10px] border bg-card text-sm shadow-lg shadow-black/5">
                    <div className="flex justify-between gap-2 border-b px-4 py-3 text-xs">
                      <span className="font-medium">{head}</span>
                      <span className="font-mono text-muted-foreground">{tag}</span>
                    </div>
                    {rows.map((row) => (
                      <div key={row} className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0">
                        <Check className="size-4 shrink-0 text-primary" />
                        <span className="min-w-0 truncate">{row}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="features" className="bg-foreground text-background">
        <div className={PAD}>
          <p className={`${EYEBROW} text-background/60`}>02 — Features</p>
          <h2 className={`${H2} max-w-[820px]`}>Everything outbound needs, in one place</h2>
        </div>
        <ul className="grid border-t border-background/15 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="border-b border-background/15 px-4 py-10 sm:px-8 lg:border-r lg:border-b-0 lg:last:border-r-0">
              <Icon className="mb-10 size-6" aria-hidden />
              <h3 className="mb-3 text-2xl font-medium tracking-[-0.03em]">{title}</h3>
              <p className="text-sm leading-relaxed text-background/65">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="demo" className="grid border-b md:grid-cols-2">
        <div className={PAD}>
          <p className={`${EYEBROW} text-muted-foreground`}>03 — Book a demo</p>
          <h2 className={H2}>See Outlead work on your market</h2>
          <p className="mt-6 max-w-[460px] text-lg leading-relaxed text-muted-foreground">
            Tell us a little about your company. We&apos;ll show you the leads Outlead finds for you and the
            emails it would send.
          </p>
          <ul className="mt-8 border-t border-foreground">
            {[
              "A live walkthrough using your own domain",
              "Straight answers on credits, sending and data",
              "No commitment",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3 border-b py-4 text-base">
                <Check className="size-4 shrink-0 text-primary" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className={`${PAD} flex justify-center bg-card md:border-l`}>
          <DemoForm />
        </div>
      </section>

      <section id="faq" className="grid md:grid-cols-[1fr_2fr]">
        <div className={PAD}>
          <p className={`${EYEBROW} text-muted-foreground`}>04 — FAQ</p>
          <h2 className={H2}>Questions, answered</h2>
        </div>
        <div className={`${PAD} md:border-l`}>
          <Accordion type="single" collapsible className="border-t border-foreground">
            {FAQ.map(([question, answer]) => (
              <AccordionItem key={question} value={question}>
                <AccordionTrigger className="py-5 text-lg font-medium">{question}</AccordionTrigger>
                <AccordionContent className="max-w-[640px] text-base text-muted-foreground">{answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section id="stories" className={`${PAD} border-t`}>
        <div className="flex flex-wrap items-end gap-4">
          <h2 className="text-5xl leading-[0.95] font-medium tracking-[-0.05em] md:text-[96px]">
            What customers say<span className="text-primary">.</span>
          </h2>
          <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold text-muted-foreground">
            Coming soon
          </span>
        </div>
        <ul className="mt-12 grid gap-6 lg:grid-cols-3">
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
        <ul className="mt-8 flex flex-wrap gap-4">
          {[1, 2, 3, 4, 5].map((slot) => (
            <li
              key={slot}
              className="flex h-10 w-[120px] items-center justify-center rounded-lg border border-dashed border-input text-sm text-muted-foreground"
            >
              Logo
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
