import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { BudgetForm } from "@/components/outreach/forms";
import { CampaignCards } from "@/components/overview/campaign-cards";
import { KpiStrip } from "@/components/overview/kpi-strip";
import { ProjectState } from "@/components/overview/project-state";
import { SpendChart } from "@/components/overview/spend-chart";
import { orNull } from "@/components/setup/fallback";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, wallets } from "@/db/schema";
import { formatWhen } from "@/lib/format";
import { emailsPerDollar } from "@/lib/review";
import { getCustomerAnalytics, getDailySpend } from "@/server/analytics/service";
import { priceOf } from "@/server/billing/charge";
import { HOLD_DAYS } from "@/server/billing/rebalance";
import { listCampaigns, listHotLeads } from "@/server/gateway";
import { dailyPriceMicros, projectFor } from "@/server/outreach/service";
import { syncOnVisit } from "@/server/outreach/visit";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Home" };
export const maxDuration = 60;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (micros: number) => usd.format(micros / 1_000_000);

export default async function OverviewPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  await syncOnVisit(accountId);
  const project = await projectFor(accountId);
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const available = Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0));

  if (project?.status !== "ready") {
    return (
      <>
        <PageTitle>Home</PageTitle>
        <ProjectState project={project} available={available} />
      </>
    );
  }

  const [analytics, campaigns, hot, spend, [account]] = await Promise.all([
    getCustomerAnalytics(accountId, "7d"),
    orNull(listCampaigns(accountId)),
    orNull(listHotLeads(accountId)),
    getDailySpend(accountId),
    db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId)),
  ]);
  const daily = await dailyPriceMicros(project.dailyBudgetUsd);
  const chosen = await dailyPriceMicros(project.chosenBudgetUsd);
  const perDollar = emailsPerDollar((await priceOf("email_send")).customerUnitPriceMicros);
  const active = (campaigns ?? []).filter((c) => c.status !== "archived");
  const waiting = active.find((c) => c.status === "review");
  const { replies, hotLeads, emailsSent } = analytics;
  const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const headline = analytics.unavailable
    ? "Your outreach at a glance."
    : replies > 0
      ? `${count(replies, "reply", "replies")} this week. ${count(hotLeads, "hot lead", "hot leads")}.`
      : waiting
        ? "A campaign is ready for your review."
        : "No replies yet this week.";

  // What the owner has to do next, if anything.
  const lowBudget = !project.reviewGate && daily < chosen;
  const action =
    account?.status !== "active"
      ? null
      : lowBudget
        ? {
            text:
              daily === 0
                ? "Sending stopped because your credit no longer covers a daily budget. It resumes automatically after a top-up."
                : `Your credit covers ${money(daily)} a day, less than the ${money(chosen)} you chose. Your budget goes back up automatically after a top-up.`,
            label: "Top up",
            href: "/app/billing",
          }
        : waiting
          ? { text: `${waiting.name} is waiting for your review.`, label: "Review campaign", href: `/app/campaigns/${waiting.id}` }
          : available === 0
            ? { text: "You have no credit left. Add credit to keep searching and sending.", label: "Top up", href: "/app/billing" }
            : null;

  return (
    <div className="mx-auto max-w-[1232px]">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="font-mono text-xs tracking-[0.06em] text-muted-foreground uppercase">
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })}
          </p>
          <h1 className="mt-2.5 max-w-[720px] text-[34px] leading-[1.02] font-medium tracking-[-0.045em] text-balance md:text-[44px]">
            {headline}
          </h1>
        </div>
        <Button asChild>
          <Link href="/app/inbox">Open replies →</Link>
        </Button>
      </div>

      {analytics.unavailable && (
        <div className="mt-6">
          <FormAlert neutral message="We couldn't load your numbers just now. Please refresh in a moment." />
        </div>
      )}
      <p className="mt-8 mb-2 text-xs text-muted-foreground">Last 7 days</p>
      <KpiStrip
        items={[
          ["Emails sent", emailsSent.toLocaleString("en-US")],
          ["Replies", replies.toLocaleString("en-US")],
          ["Reply rate", `${analytics.replyRate.toFixed(1)}%`],
          ["Hot leads", hotLeads.toLocaleString("en-US")],
          ["Spend per hot lead", hotLeads > 0 ? money(analytics.outreachSpendMicros / hotLeads) : "—"],
        ]}
      />

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <SpendChart days={spend} />
          <section aria-labelledby="campaigns-title">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="campaigns-title" className="text-[15px] font-semibold">
                Campaigns
              </h2>
              {active.length > 0 && (
                <Link href="/app/campaigns" className="text-sm text-muted-foreground hover:text-foreground">
                  View all {active.length} →
                </Link>
              )}
            </div>
            {campaigns ? (
              <CampaignCards campaigns={active.slice(0, 4)} stats={analytics.campaigns} />
            ) : (
              <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {action && (
            <section aria-labelledby="action-title" className="rounded-xl bg-foreground p-5 text-background">
              <h2 id="action-title" className="font-mono text-[11px] tracking-[0.06em] text-background/60 uppercase">
                Action needed
              </h2>
              <p className="mt-2 text-[17px] leading-snug font-medium tracking-[-0.02em] break-words">{action.text}</p>
              <Link href={action.href} className="mt-3.5 inline-block rounded-full bg-background px-4 py-2 text-sm font-medium text-foreground">
                {action.label}
              </Link>
            </section>
          )}

          <section aria-labelledby="budget-title" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="budget-title" className="text-sm font-semibold">
                Daily budget
              </h2>
              {!project.reviewGate && <span className="text-[26px] font-medium tracking-[-0.04em]">{money(chosen)}</span>}
            </div>
            {project.reviewGate ? (
              <p className="text-sm text-muted-foreground">
                You set your daily budget when you approve your first campaign. Nothing is sent before that.
              </p>
            ) : (
              <>
                {/* Rounded up, so saving the shown value keeps the same budget. */}
                <BudgetForm current={Math.ceil(chosen / 1_000_000)} emailsPerDollar={perDollar} />
                <dl className="flex flex-col gap-1 border-t pt-3 text-sm">
                  {[
                    ["Per day, up to", money(daily)],
                    ["Available credit", money(available)],
                    ["Reserved for campaigns", money(project.holdMicros)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-mono">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-xs text-muted-foreground">
                  We reserve {HOLD_DAYS} days of budget from your credit and charge only for emails sent. The amount
                  you enter is rounded down to the nearest step we can send. If your credit covers less, we lower the
                  daily amount and raise it again after a top-up.{" "}
                  <Link href="/app/billing" className={LINK}>
                    Top up
                  </Link>
                </p>
              </>
            )}
          </section>

          <section aria-labelledby="hot-title" className="rounded-xl border bg-card">
            <div className="flex justify-between gap-2 border-b px-5 py-3.5">
              <h2 id="hot-title" className="text-sm font-semibold">
                Latest hot leads
              </h2>
              <Link href="/app/hot-leads" className="text-xs text-muted-foreground hover:text-foreground">
                View all
              </Link>
            </div>
            {!hot || hot.length === 0 ? (
              <p className="px-5 py-3.5 text-sm text-muted-foreground">
                {hot ? "No hot leads yet." : "We couldn't load your hot leads just now."}
              </p>
            ) : (
              <ul className="divide-y">
                {hot.slice(0, 5).map((h) => (
                  <li key={`${h.campaignId}:${h.personId}`} className="px-5 py-3 text-sm">
                    <Link href={`/app/inbox?open=${h.campaignId}:${h.personId}`} className="font-medium break-words hover:underline">
                      {h.name ?? h.email ?? "Contact"}
                    </Link>
                    {h.whyHot && <p className="break-words">{h.whyHot}</p>}
                    <p className="text-xs break-words text-muted-foreground">
                      {[h.companyName, formatWhen(h.repliedAt)].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
