import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { BudgetForm } from "@/components/outreach/forms";
import { CampaignCards } from "@/components/overview/campaign-cards";
import { KpiStrip } from "@/components/overview/kpi-strip";
import { ProjectState } from "@/components/overview/project-state";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, wallets } from "@/db/schema";
import { emailsPerDollar } from "@/lib/review";
import { getCustomerAnalytics } from "@/server/analytics/service";
import { Busy, priceOf } from "@/server/billing/charge";
import { HOLD_DAYS } from "@/server/billing/rebalance";
import { listCampaigns } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import { dailyPriceMicros, projectFor } from "@/server/outreach/service";
import { syncOnVisit } from "@/server/outreach/visit";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Overview" };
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
        <PageTitle>Overview</PageTitle>
        <ProjectState project={project} available={available} />
      </>
    );
  }

  const [analytics, campaigns, [account]] = await Promise.all([
    getCustomerAnalytics(accountId, "7d"),
    listCampaigns(accountId).catch((error) => {
      if (error instanceof Busy || error instanceof GatewayError) return null;
      throw error;
    }),
    db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId)),
  ]);
  const daily = await dailyPriceMicros(project.dailyBudgetUsd);
  const chosen = await dailyPriceMicros(project.chosenBudgetUsd);
  const perDollar = emailsPerDollar((await priceOf("email_send")).customerUnitPriceMicros);
  const counts = Object.fromEntries(analytics.campaigns.map((c) => [c.campaignId, c.collectedLeadsTotal]));

  return (
    <>
      <PageTitle>Overview</PageTitle>
      <p className="-mt-4 mb-6 text-sm break-words text-muted-foreground">{project.domain}</p>
      <div className="flex flex-col gap-6">
        {analytics.unavailable && (
          <FormAlert neutral message="We couldn't load your numbers just now. Please refresh in a moment." />
        )}
        <KpiStrip data={analytics} />

        <section aria-labelledby="budget-title" className="flex flex-col gap-4 rounded-[12px] border bg-card p-6">
          <h2 id="budget-title" className="text-base font-semibold">
            Email budget
          </h2>
          {project.reviewGate ? (
            <p className="text-sm text-muted-foreground">
              You set your daily budget when you approve your first campaign. Nothing is sent before that.
            </p>
          ) : (
            <>
              {account?.status === "active" && daily < chosen && (
                <FormAlert
                  message={
                    daily === 0
                      ? "Sending stopped because your credit no longer covers a daily budget. It resumes automatically after a top-up."
                      : `Your credit covers ${money(daily)} a day, less than the ${money(chosen)} you chose. Your budget goes back up automatically after a top-up.`
                  }
                />
              )}
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Per day, up to", money(daily)],
                  ["Your daily budget", money(chosen)],
                  ["Available credit", money(available)],
                  ["Reserved for campaigns", money(project.holdMicros)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="font-mono text-2xl font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-muted-foreground">
                We reserve {HOLD_DAYS} days of budget from your credit and charge only for emails sent. The
                amount you enter is rounded down to the nearest step we can send. If your credit covers less, we
                lower the daily amount and raise it again after a top-up.{" "}
                <Link href="/app/billing" className={LINK}>
                  Top up
                </Link>
              </p>
              <div className="max-w-[360px]">
                {/* Rounded up, so saving the shown value keeps the same budget. */}
                <BudgetForm current={Math.ceil(chosen / 1_000_000)} emailsPerDollar={perDollar} />
              </div>
            </>
          )}
        </section>

        <section aria-labelledby="campaigns-title">
          <h2 id="campaigns-title" className="mb-3 text-base font-semibold">
            Campaigns
          </h2>
          {campaigns ? (
            <CampaignCards campaigns={campaigns} counts={counts} />
          ) : (
            <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
          )}
        </section>
      </div>
    </>
  );
}
