import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { CampaignRail } from "@/components/campaigns/campaign-rail";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import {
  CampaignLifecycleControls,
  FindLeadsButton,
  ImportLeadsForm,
  ResumeButton,
} from "@/components/outreach/campaign-controls";
import { AutoRefresh } from "@/components/outreach/forms";
import { ReviewPanel } from "@/components/review/review-panel";
import { SampleEmails } from "@/components/review/sample-emails";
import { StageTracker } from "@/components/review/stage-tracker";
import { orNull } from "@/components/setup/fallback";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { wallets } from "@/db/schema";
import { formatWhen } from "@/lib/format";
import { emailsPerDollar, reviewDeadline, stageIndex, statusLabel } from "@/lib/review";
import { getCustomerAnalytics } from "@/server/analytics/service";
import { Busy, priceOf } from "@/server/billing/charge";
import { HOLD_DAYS } from "@/server/billing/rebalance";
import { getCampaignReview, listCampaignLeads, listCampaigns } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { dailyPriceMicros, projectFor } from "@/server/outreach/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Campaign" };
export const maxDuration = 60;

const CARD = "rounded-xl border bg-card p-5";
const TABS = [
  ["brief", "Brief"],
  ["leads", "Leads"],
  ["funnel", "Funnel"],
] as const;

const back = (
  <p className="mb-2">
    <Link href="/app/campaigns" className={`text-sm ${LINK}`}>
      ← Back to campaigns
    </Link>
  </p>
);

export default async function CampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const requested = (await searchParams).tab;
  const tab = TABS.find(([key]) => key === requested)?.[0] ?? "brief";
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  let review;
  try {
    review = await getCampaignReview(accountId, Number(id));
  } catch (error) {
    if (error instanceof NotFound) notFound();
    if (!(error instanceof Busy || error instanceof GatewayError)) throw error;
    return (
      <>
        {back}
        <PageTitle>Campaign</PageTitle>
        <FormAlert message="We couldn't load this campaign. Please refresh in a moment." />
      </>
    );
  }
  const { campaign, state, counts } = review;
  const { status } = campaign;
  const awaiting = status === "review" || (status === "listening" && !review.approvedAt && !!review.firstSeenAt);
  const searching = state.state === "searching" || state.state === "preparing";

  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const project = await projectFor(accountId);
  const price = await priceOf("email_send");
  const budget = review.chosenBudgetUsd > 0 ? await dailyPriceMicros(review.chosenBudgetUsd) : 0;
  const d = campaign.definition;
  const targeting = [
    ["What you offer", d.offer],
    ["Customer problem", d.customerProblem],
    ["Target role", d.targetRole],
    ["Geography", d.targetGeography],
    ["Company size", d.targetCompanySize],
    ["Good signs", d.positiveCriteria.join(", ")],
    ["Disqualifiers", d.negativeCriteria.join(", ")],
    ["Example clients", d.exampleClients.join(", ")],
  ].filter(([, value]) => value);

  const [campaigns, analytics, leads] = await Promise.all([
    orNull(listCampaigns(accountId)),
    getCustomerAnalytics(accountId, "all"),
    tab === "leads" ? orNull(listCampaignLeads(accountId, campaign.id, { limit: 50 })) : null,
  ]);
  const stats = analytics.campaigns.find((c) => c.campaignId === campaign.id);
  const funnel = [
    ["Leads found", counts.collectedLeads],
    ["Ready to email", counts.leadPool],
    ["Emails sent", stats?.emailsSent ?? 0],
    ["Replied", stats?.replies ?? 0],
    ["Hot", stats?.hotLeads ?? 0],
  ] as const;
  const largest = Math.max(...funnel.map(([, value]) => value), 1);

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
      <CampaignRail campaigns={campaigns ?? []} stats={analytics.campaigns} selected={campaign.id} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted-foreground uppercase">Campaign · {statusLabel(status)}</p>
            <h1 className="mt-2 text-[32px] leading-[1.05] font-medium tracking-[-0.045em] break-words md:text-[40px]">
              {campaign.name}
            </h1>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            {status === "listening" && review.approvedAt && <ResumeButton campaignId={campaign.id} />}
            <CampaignLifecycleControls campaignId={campaign.id} status={status} />
          </div>
        </div>

        <div className="mt-7">
          <StageTracker currentIndex={stageIndex(status)} />
        </div>

        <nav aria-label="Campaign sections" className="mt-7 flex gap-6 border-b">
          {TABS.map(([key, label]) => (
            <Link
              key={key}
              href={`/app/campaigns/${campaign.id}?tab=${key}`}
              aria-current={key === tab ? "page" : undefined}
              scroll={false}
              className={`-mb-px border-b-[1.5px] py-2.5 text-sm font-medium ${key === tab ? "border-foreground" : "border-transparent text-muted-foreground"}`}
            >
              {label}
              {key === "leads" && counts.collectedLeads > 0 && ` ${counts.collectedLeads.toLocaleString("en-US")}`}
            </Link>
          ))}
        </nav>

        <div className="mt-5 flex flex-col gap-6">
          {tab === "brief" && (
            <>
              <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
                <section aria-labelledby="targeting-title" className="min-w-0 rounded-xl border bg-card px-5 py-1">
                  <h2 id="targeting-title" className="sr-only">
                    Who this campaign targets
                  </h2>
                  {targeting.length === 0 && <p className="border-b py-4 text-sm text-muted-foreground">No targeting details yet.</p>}
                  <dl>
                    {targeting.map(([label, value]) => (
                      <div key={label} className="grid gap-1 border-b py-3.5 text-sm sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="leading-relaxed break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="py-3.5 text-sm">
                    <Link href={`/app/setup?campaign=${campaign.id}#targeting`} className={LINK}>
                      Edit targeting
                    </Link>
                  </p>
                </section>

                <section aria-labelledby="state-title" className={`flex flex-col gap-3 ${CARD}`}>
                  <h2 id="state-title" className="text-sm font-semibold">
                    {state.label}
                  </h2>
                  {state.detail && <p className="text-sm text-muted-foreground">{state.detail}</p>}
                  {status === "discovery" &&
                    (searching ? (
                      // The provider allows about one status read a minute.
                      <AutoRefresh seconds={60} />
                    ) : (
                      <>
                        <p className="text-sm text-muted-foreground">Nothing is sent during the lead search.</p>
                        <FindLeadsButton campaignId={campaign.id} />
                      </>
                    ))}
                  <p>
                    <Link href={`/app/sent?campaign=${campaign.id}`} className={`text-sm ${LINK}`}>
                      View sent emails
                    </Link>
                  </p>
                </section>
              </div>

              {awaiting && (
                <>
                  <section aria-labelledby="leads-title" className={`flex flex-col gap-4 ${CARD}`}>
                    <h2 id="leads-title" className="text-sm font-semibold">
                      Review before sending
                    </h2>
                    <dl className="flex flex-wrap gap-8 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Leads found</dt>
                        <dd className="text-2xl font-medium">{counts.collectedLeads}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Ready to email</dt>
                        <dd className="text-2xl font-medium">{counts.leadPool}</dd>
                      </div>
                    </dl>
                    <h3 className="text-sm font-medium">Sample emails</h3>
                    <SampleEmails emails={review.previews} />
                    <p className="text-sm text-muted-foreground">
                      Approval covers the whole campaign: approving leads one by one isn&apos;t available.
                    </p>
                  </section>
                  <ReviewPanel
                    campaignId={campaign.id}
                    defaultBudget={budget ? Math.ceil(budget / 1_000_000) : null}
                    availableDollars={Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0)) / 1_000_000}
                    reservedDollars={(project?.holdMicros ?? 0) / 1_000_000}
                    holdDays={HOLD_DAYS}
                    emailsPerDollar={emailsPerDollar(price.customerUnitPriceMicros)}
                    deadline={reviewDeadline(review.firstSeenAt, review.autoManage)}
                    gated={review.reviewGate}
                  />
                </>
              )}
            </>
          )}

          {tab === "leads" && (
            <>
              <section aria-label="Contacted leads" className="overflow-x-auto rounded-xl border bg-card">
                {!leads ? (
                  <p className="p-5 text-sm text-muted-foreground">We couldn&apos;t load the leads just now.</p>
                ) : leads.leads.length === 0 ? (
                  <p className="p-5 text-sm text-muted-foreground">No one has been emailed in this campaign yet.</p>
                ) : (
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        {["Person", "Company", "Email", "Last sent", "Stage"].map((heading) => (
                          <th key={heading} scope="col" className="px-5 py-2.5 font-normal">
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {leads.leads.map((l) => (
                        <tr key={l.personId}>
                          <td className="px-5 py-3 font-medium">
                            {l.erased ? "Removed at the contact's request" : (l.name ?? "Contact")}
                          </td>
                          <td className="px-5 py-3 text-muted-foreground">
                            {[l.jobTitle, l.companyName].filter(Boolean).join(" · ")}
                          </td>
                          <td className="px-5 py-3 font-mono text-xs break-all text-muted-foreground">{l.email}</td>
                          <td className="px-5 py-3 font-mono text-xs whitespace-nowrap">{formatWhen(l.lastSentAt)}</td>
                          <td className="px-5 py-3">
                            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs whitespace-nowrap">
                              {l.status ?? (l.replied ? "Replied" : l.bounced ? "Bounced" : "Sent")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
              <section aria-labelledby="import-title" className={CARD}>
                <h2 id="import-title" className="mb-3 text-sm font-semibold">
                  Import leads
                </h2>
                <ImportLeadsForm campaignId={campaign.id} />
              </section>
            </>
          )}

          {tab === "funnel" && (
            <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card sm:grid-cols-5">
              {funnel.map(([label, value]) => (
                <div
                  key={label}
                  className="flex min-h-[220px] flex-col-reverse border-r p-5 last:border-r-0"
                  // The tinted part shows this step's size against the largest one.
                  style={{ background: `linear-gradient(to top, var(--sidebar-accent) ${(value / largest) * 100}%, transparent 0)` }}
                >
                  <dt className="mt-0.5 text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-3xl font-medium tracking-[-0.04em]">{value.toLocaleString("en-US")}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}
