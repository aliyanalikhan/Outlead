import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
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
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { wallets } from "@/db/schema";
import { emailsPerDollar, reviewDeadline, stageIndex, statusLabel } from "@/lib/review";
import { Busy, priceOf } from "@/server/billing/charge";
import { HOLD_DAYS } from "@/server/billing/rebalance";
import { getCampaignReview } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { dailyPriceMicros, projectFor } from "@/server/outreach/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Campaign" };
export const maxDuration = 60;

const CARD = "rounded-[12px] border bg-card p-6";

const back = (
  <p className="mb-2">
    <Link href="/app/campaigns" className={`text-sm ${LINK}`}>
      ← Back to campaigns
    </Link>
  </p>
);

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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
    ["Target role", d.targetRole],
    ["Geography", d.targetGeography],
    ["Company size", d.targetCompanySize],
    ["What you offer", d.offer],
    ["Customer problem", d.customerProblem],
    ["Good signs", d.positiveCriteria.join(", ")],
    ["Disqualifiers", d.negativeCriteria.join(", ")],
    ["Example clients", d.exampleClients.join(", ")],
  ].filter(([, value]) => value);

  return (
    <>
      {back}
      <div className="flex flex-wrap items-baseline gap-3">
        <PageTitle>{campaign.name}</PageTitle>
        <Badge variant="outline">{statusLabel(status)}</Badge>
      </div>
      <StageTracker currentIndex={stageIndex(status)} />

      <div className="mt-6 flex flex-col gap-6">
        <section aria-labelledby="state-title" className={`flex flex-col gap-3 ${CARD}`}>
          <h2 id="state-title" className="text-base font-semibold">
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
          {status === "listening" && review.approvedAt && <ResumeButton campaignId={campaign.id} />}
          <CampaignLifecycleControls campaignId={campaign.id} status={status} />
          <p>
            <Link href={`/app/sent?campaign=${campaign.id}`} className={`text-sm ${LINK}`}>
              View sent emails
            </Link>
          </p>
        </section>

        <section aria-labelledby="targeting-title" className={CARD}>
          <div className="mb-3 flex flex-wrap justify-between gap-2">
            <h2 id="targeting-title" className="text-base font-semibold">
              Who this campaign targets
            </h2>
            <Link href={`/app/setup/targeting?campaign=${campaign.id}`} className={`text-sm ${LINK}`}>
              Edit targeting
            </Link>
          </div>
          {targeting.length === 0 ? (
            <p className="text-sm text-muted-foreground">No targeting details yet.</p>
          ) : (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {targeting.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {awaiting && (
          <>
            <section aria-labelledby="leads-title" className={`flex flex-col gap-4 ${CARD}`}>
              <h2 id="leads-title" className="text-base font-semibold">
                Review before sending
              </h2>
              <dl className="flex flex-wrap gap-8 text-sm">
                <div>
                  <dt className="text-muted-foreground">Leads found</dt>
                  <dd className="font-mono text-2xl font-semibold">{counts.collectedLeads}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Ready to email</dt>
                  <dd className="font-mono text-2xl font-semibold">{counts.leadPool}</dd>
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

        <section aria-labelledby="import-title" className={CARD}>
          <h2 id="import-title" className="mb-3 text-base font-semibold">
            Import leads
          </h2>
          <ImportLeadsForm campaignId={campaign.id} />
        </section>
      </div>
    </>
  );
}
