import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { StatusPill } from "@/components/overview/campaign-table";
import { Working } from "@/components/overview/working";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import {
  CampaignLifecycleControls,
  FindLeadsButton,
  ImportLeadsForm,
  ResumeButton,
} from "@/components/outreach/campaign-controls";
import { AutoRefresh, BudgetForm } from "@/components/outreach/forms";
import { ReviewPanel } from "@/components/review/review-panel";
import { SampleEmails } from "@/components/review/sample-emails";
import { StageTracker } from "@/components/review/stage-tracker";
import { orNull } from "@/components/setup/fallback";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { wallets } from "@/db/schema";
import { emailsPerDollar, reviewDeadline, stageIndex } from "@/lib/review";
import { getCustomerAnalytics } from "@/server/analytics/service";
import { Busy, priceOf } from "@/server/billing/charge";
import { HOLD_DAYS, MIN_BUDGET_USD } from "@/server/billing/rebalance";
import { getCampaignReview, listCampaignLeads } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { dailyPriceMicros, projectFor } from "@/server/outreach/service";
import { InternalLeadForms } from "@/components/mailboxes/mailbox-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { setInternalCampaignStatusAction } from "@/server/internal/actions";
import { isInternalProvider } from "@/server/internal/config";
import { getInternalCampaignDetail, listInternalCampaignLeads } from "@/server/internal/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Campaign" };
// Starting a search may first run the content check on the company profile, up to 90 seconds.
export const maxDuration = 120;

const CARD = "rounded-[10px] border bg-card px-[18px] py-4";
const TABS = [
  ["setup", "Setup"],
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
  const tab = TABS.find(([key]) => key === requested)?.[0] ?? "setup";
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  if (isInternalProvider()) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (!isUuid) notFound();
    const detail = await getInternalCampaignDetail(accountId, id);
    if (!detail) notFound();
    const leads = await listInternalCampaignLeads(accountId, id, 200);
    const { campaign, counts } = detail;

    return (
      <div className="mx-auto flex max-w-[1200px] flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[28px] font-medium tracking-[-0.03em] break-words">{campaign.name}</h1>
              <Badge variant={campaign.status === "active" ? "default" : "outline"}>{campaign.status}</Badge>
            </div>
            <p className="mt-1">
              <Link href="/app/campaigns" className={`text-sm ${LINK}`}>
                ← Back to campaigns
              </Link>
            </p>
          </div>
          <form action={setInternalCampaignStatusAction}>
            <input type="hidden" name="campaignId" value={campaign.id} />
            <input type="hidden" name="status" value={campaign.status === "active" ? "paused" : "active"} />
            <Button type="submit" variant={campaign.status === "active" ? "outline" : "default"}>
              {campaign.status === "active" ? "Pause campaign" : "Start sending emails"}
            </Button>
          </form>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["Total leads", counts.total],
            ["Ready to send", counts.pending],
            ["Contacted", counts.contacted],
            ["Replied", counts.replied],
            ["Hot leads", counts.hot],
          ].map(([label, value]) => (
            <div key={String(label)} className={CARD}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-2xl font-medium">{Number(value).toLocaleString("en-US")}</dd>
            </div>
          ))}
        </dl>

        <section className={CARD}>
          <h2 className="mb-1 text-base font-semibold">Add or discover verified leads</h2>
          <p className="text-xs text-muted-foreground">
            Upload a CSV (up to 10,000 rows), run automated discovery, or sync an external dataset. Every address is
            verified before saving.
          </p>
          <InternalLeadForms campaignId={campaign.id} />
        </section>

        <section className="overflow-x-auto rounded-[10px] border bg-card">
          <div className="border-b px-[18px] py-3">
            <h2 className="font-semibold">Leads ({counts.total})</h2>
          </div>
          {leads.length === 0 ? (
            <p className="px-[18px] py-6 text-sm text-muted-foreground">
              No leads added yet. Use the tools above to discover or upload verified leads.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b bg-background text-xs text-muted-foreground">
                  <th className="px-[18px] py-2 font-normal">Email</th>
                  <th className="px-[18px] py-2 font-normal">Name</th>
                  <th className="px-[18px] py-2 font-normal">Company</th>
                  <th className="px-[18px] py-2 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td className="px-[18px] py-2.5 font-mono text-xs">{l.email}</td>
                    <td className="px-[18px] py-2.5 text-muted-foreground">
                      {[l.firstName, l.lastName].filter(Boolean).join(" ") || "—"}
                    </td>
                    <td className="px-[18px] py-2.5 text-muted-foreground">{l.companyName ?? l.companyDomain ?? "—"}</td>
                    <td className="px-[18px] py-2.5">
                      <Badge variant={l.leadTag === "hot" ? "default" : "outline"}>
                        {l.leadTag === "hot" ? "hot" : l.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    );
  }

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

  const [analytics, leads] = await Promise.all([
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
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[30px] font-medium tracking-[-0.04em] break-words md:text-[34px]">{campaign.name}</h1>
            <StatusPill status={status} />
          </div>
          <p className="mt-1.5">
            <Link href="/app/campaigns" className={LINK}>
              ← Back to campaigns
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {status === "listening" && review.approvedAt && <ResumeButton campaignId={campaign.id} />}
          <CampaignLifecycleControls campaignId={campaign.id} status={status} />
        </div>
      </div>

      <StageTracker currentIndex={stageIndex(status)} />

      <div className="grid items-start gap-5 xl:grid-cols-[2fr_1fr]">
        <div className="min-w-0 rounded-[10px] border bg-card">
          <nav aria-label="Campaign sections" className="flex gap-5 border-b px-[18px]">
            {TABS.map(([key, label]) => (
              <Link
                key={key}
                href={`/app/campaigns/${campaign.id}?tab=${key}`}
                aria-current={key === tab ? "page" : undefined}
                scroll={false}
                className={`-mb-px border-b-[1.5px] py-3 font-medium ${key === tab ? "border-foreground" : "border-transparent text-muted-foreground"}`}
              >
                {label}
                {key === "leads" && counts.collectedLeads > 0 && ` ${counts.collectedLeads.toLocaleString("en-US")}`}
              </Link>
            ))}
          </nav>

          {tab === "setup" && (
            <section aria-labelledby="targeting-title" className="px-[18px] py-1">
              <h2 id="targeting-title" className="sr-only">
                Who this campaign targets
              </h2>
              {targeting.length === 0 && <p className="border-b py-4 text-muted-foreground">No targeting details yet.</p>}
              <dl>
                {targeting.map(([label, value]) => (
                  <div key={label} className="grid gap-1 border-b py-4 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="leading-relaxed break-words">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="py-3.5">
                <Link href={`/app/setup/targeting?campaign=${campaign.id}`} className={LINK}>
                  Edit targeting →
                </Link>
              </p>
            </section>
          )}

          {tab === "leads" && (
            <>
              <section aria-label="Contacted leads" className="overflow-x-auto">
                {!leads ? (
                  <p className="p-[18px] text-muted-foreground">We couldn&apos;t load the leads just now.</p>
                ) : leads.leads.length === 0 ? (
                  <p className="p-[18px] text-muted-foreground">No one has been emailed in this campaign yet.</p>
                ) : (
                  <table className="w-full min-w-[640px] text-left">
                    <thead>
                      <tr className="border-b bg-background text-xs text-muted-foreground">
                        {["Person", "Company", "Email", "Status"].map((heading) => (
                          <th key={heading} scope="col" className="px-[18px] py-2 font-normal">
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {leads.leads.map((l) => (
                        <tr key={l.personId}>
                          <td className="px-[18px] py-3 font-medium">
                            {l.erased ? "Removed at the contact's request" : (l.name ?? "Contact")}
                          </td>
                          <td className="px-[18px] py-3 text-muted-foreground">
                            {[l.jobTitle, l.companyName].filter(Boolean).join(" · ")}
                          </td>
                          <td className="px-[18px] py-3 font-mono text-xs break-all text-muted-foreground">{l.email}</td>
                          <td className="px-[18px] py-3 whitespace-nowrap">
                            {l.status ?? (l.replied ? "Replied" : l.bounced ? "Bounced" : "Sent")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
              <section aria-labelledby="import-title" className="border-t px-[18px] py-4">
                <h2 id="import-title" className="mb-3 font-semibold">
                  Import leads
                </h2>
                <ImportLeadsForm campaignId={campaign.id} />
              </section>
            </>
          )}

          {tab === "funnel" && (
            <dl className="grid gap-4 p-[18px]">
              {funnel.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[110px_minmax(0,1fr)_70px] items-center gap-3.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd aria-hidden className="h-[22px] rounded bg-sidebar">
                    <span className="block h-full min-w-[3px] rounded bg-foreground" style={{ width: `${(value / largest) * 100}%` }} />
                  </dd>
                  <dd className="text-right font-mono">{value.toLocaleString("en-US")}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <section aria-labelledby="state-title" className={`flex min-w-0 flex-col gap-3 ${CARD}`}>
          <h2 id="state-title" className="font-semibold">
            {state.label}
          </h2>
          {state.detail && <p className="text-muted-foreground">{state.detail}</p>}
          {status === "discovery" &&
            (searching ? (
              <>
                <Working steps={["Searching for matching companies", "Finding the right people"]} />
                {/* The provider allows about one status read a minute. */}
                <AutoRefresh seconds={60} />
              </>
            ) : (
              <>
                <p className="text-muted-foreground">Nothing is sent during the lead search.</p>
                {(project?.dailyBudgetUsd ?? 0) > 0 ? (
                  <FindLeadsButton campaignId={campaign.id} />
                ) : (
                  <>
                    <p className="text-muted-foreground">
                      The search needs a daily budget of at least ${Math.ceil((await dailyPriceMicros(MIN_BUDGET_USD)) / 1e6)}. We
                      reserve {HOLD_DAYS} days of it from your credit and charge only for emails sent, after you approve.
                    </p>
                    <BudgetForm current={Math.ceil(budget / 1_000_000)} emailsPerDollar={emailsPerDollar(price.customerUnitPriceMicros)} />
                  </>
                )}
              </>
            ))}
          <p>
            <Link href={`/app/sent?campaign=${campaign.id}`} className={LINK}>
              View sent emails
            </Link>
          </p>
        </section>
      </div>

      {awaiting && (
        <>
          <section aria-labelledby="leads-title" className={`flex flex-col gap-4 ${CARD}`}>
            <h2 id="leads-title" className="font-semibold">
              Review before sending
            </h2>
            <dl className="flex flex-wrap gap-8">
              <div>
                <dt className="text-muted-foreground">Leads found</dt>
                <dd className="text-2xl font-medium">{counts.collectedLeads}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ready to email</dt>
                <dd className="text-2xl font-medium">{counts.leadPool}</dd>
              </div>
            </dl>
            <h3 className="font-medium">Sample emails</h3>
            <SampleEmails emails={review.previews} />
            <p className="text-muted-foreground">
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
    </div>
  );
}
