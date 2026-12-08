import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { BudgetForm } from "@/components/outreach/forms";
import { CampaignTable } from "@/components/overview/campaign-table";
import { KpiStrip } from "@/components/overview/kpi-strip";
import { Onboarding } from "@/components/overview/onboarding";
import { ProjectState } from "@/components/overview/project-state";
import { SpendChart } from "@/components/overview/spend-chart";
import { orNull } from "@/components/setup/fallback";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, wallets } from "@/db/schema";
import { emailsPerDollar } from "@/lib/review";
import { getCustomerAnalytics, getDailySpend, getDeliveredRate } from "@/server/analytics/service";
import { priceOf } from "@/server/billing/charge";
import { HOLD_DAYS, MIN_BUDGET_USD } from "@/server/billing/rebalance";
import { listCampaigns } from "@/server/gateway";
import { dailyPriceMicros, projectFor } from "@/server/outreach/service";
import { syncOnVisit } from "@/server/outreach/visit";
import { requireUser } from "@/server/session";
import { findProfile } from "@/server/setup/profile";

export const metadata: Metadata = { title: "Overview" };
export const maxDuration = 60;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (micros: number) => usd.format(micros / 1_000_000);

const RANGES = [
  ["today", "Today"],
  ["7d", "7d"],
  ["30d", "30d"],
] as const;

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; show?: string }>;
}) {
  const sp = await searchParams;
  const range = RANGES.find(([key]) => key === sp.range)?.[0] ?? "7d";
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  await syncOnVisit(accountId);
  const project = await projectFor(accountId);
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const available = Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0));

  if (project?.status !== "ready") {
    return (
      <>
        <PageTitle>Overview</PageTitle>
        <ProjectState project={project} available={available} />
      </>
    );
  }

  const [analytics, campaigns, spend, [account]] = await Promise.all([
    getCustomerAnalytics(accountId, range),
    orNull(listCampaigns(accountId)),
    getDailySpend(accountId),
    db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId)),
  ]);
  const delivered = await getDeliveredRate(accountId, range, analytics.campaigns);
  const daily = await dailyPriceMicros(project.dailyBudgetUsd);
  const chosen = await dailyPriceMicros(project.chosenBudgetUsd);
  const minimum = money(await dailyPriceMicros(MIN_BUDGET_USD));
  const perDollar = emailsPerDollar((await priceOf("email_send")).customerUnitPriceMicros);
  const waiting = campaigns?.find((c) => c.status === "review");
  const live = campaigns?.filter((c) => c.status !== "archived") ?? [];
  const onboarding = account?.status === "active" && live.length > 0 && !(await findProfile(accountId));
  // Only while nothing has got past the lead search.
  const first = live.every((c) => c.status === "discovery") ? live[0] : undefined;

  // What the owner has to do next, if anything.
  const action =
    account?.status !== "active"
      ? null
      : !project.reviewGate && daily < chosen
        ? {
            title: daily === 0 ? "Sending stopped: add credit." : "Your credit covers less than your budget.",
            text:
              daily === 0
                ? "Your credit no longer covers a daily budget. It resumes automatically after a top-up."
                : `It covers ${money(daily)} a day, less than the ${money(chosen)} you chose. Your budget goes back up after a top-up.`,
            label: "Top up",
            href: "/app/billing",
          }
        : waiting
          ? { title: "A campaign is ready for your review.", text: waiting.name, label: "Review", href: `/app/campaigns/${waiting.id}` }
          : available === 0
            ? { title: "You have no credit left.", text: "Add credit to keep searching and sending.", label: "Top up", href: "/app/billing" }
            : first && !onboarding
              ? {
                  title: "Next: find leads.",
                  text:
                    chosen === 0
                      ? `Set a daily budget below, then open ${first.name} and start the search.`
                      : `Open ${first.name} and start the search. Nothing is sent during it.`,
                  label: "Open campaign",
                  href: `/app/campaigns/${first.id}`,
                }
              : null;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-medium tracking-[-0.04em] break-words md:text-[34px]">
            Welcome back, {user.name.split(/\s+/)[0]}
          </h1>
          <p className="mt-1.5 break-words text-muted-foreground">{project.domain}</p>
        </div>
        <nav aria-label="Time range" className="flex overflow-hidden rounded-[7px] border bg-card">
          {RANGES.map(([key, label]) => (
            <Link
              key={key}
              href={`/app?range=${key}`}
              scroll={false}
              aria-current={key === range ? "true" : undefined}
              className={`px-3 py-1.5 font-medium ${key === range ? "bg-foreground text-background" : "text-muted-foreground"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {action && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-foreground bg-card px-[18px] py-3.5">
          <p className="flex min-w-0 items-center gap-3">
            <span className="size-2 shrink-0 rounded-full bg-[#0a7f53]" aria-hidden />
            <span className="min-w-0 break-words">
              <b className="font-semibold">{action.title}</b> <span className="text-muted-foreground">{action.text}</span>
            </span>
          </p>
          <Link href={action.href} className="rounded-[7px] bg-foreground px-3.5 py-2 font-medium text-background">
            {action.label}
          </Link>
        </div>
      )}

      {analytics.unavailable && (
        <FormAlert neutral message="We couldn't load your numbers just now. Please refresh in a moment." />
      )}
      <KpiStrip
        items={[
          ["Emails sent", analytics.emailsSent.toLocaleString("en-US")],
          ["Delivered rate", delivered === null ? "—" : `${delivered.toFixed(1)}%`],
          ["Replies", analytics.replies.toLocaleString("en-US")],
          ["Reply rate", `${analytics.replyRate.toFixed(1)}%`],
          ["Hot leads", analytics.hotLeads.toLocaleString("en-US")],
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <SpendChart days={spend} />
        <section aria-labelledby="budget-title" className="flex flex-col gap-3 rounded-[10px] border bg-card px-[18px] py-4">
          <div className="flex justify-between gap-2">
            <h2 id="budget-title" className="font-semibold">
              Daily budget
            </h2>
            <span className="font-mono text-xs text-muted-foreground">email only</span>
          </div>
          {chosen === 0 && (
            <p className="text-muted-foreground">
              Set a budget of at least {minimum} a day before your first lead search. Nothing is sent until you approve a
              campaign.
            </p>
          )}
          <p className="text-[44px] font-medium tracking-[-0.045em]">
            {money(chosen)}
            <span className="text-sm tracking-normal text-muted-foreground"> / day</span>
          </p>
          {/* Rounded up, so saving the shown value keeps the same budget. */}
          <BudgetForm current={Math.ceil(chosen / 1_000_000)} emailsPerDollar={perDollar} />
          <dl className="flex flex-col gap-2 border-t pt-3">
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
            We reserve {HOLD_DAYS} days of budget from your credit and charge only for emails sent. The amount you
            enter is rounded down to the nearest step we can send. If your credit covers less, we lower the daily
            amount and raise it again after a top-up.{" "}
            <Link href="/app/billing" className={LINK}>
              Top up
            </Link>
          </p>
        </section>
      </div>

      {onboarding && <Onboarding accountId={accountId} campaignIds={live.map((c) => c.id)} />}

      {campaigns ? (
        <CampaignTable campaigns={campaigns} stats={analytics.campaigns} show={sp.show} href={(show) => `/app?range=${range}&show=${show}`} />
      ) : (
        <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
      )}
    </div>
  );
}
