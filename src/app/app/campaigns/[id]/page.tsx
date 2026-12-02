import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { LINK } from "@/components/auth/auth-ui";
import {
  CampaignLifecycleControls,
  CampaignSettingsForm,
  ImportLeadsForm,
} from "@/components/outreach/campaign-controls";
import { ReviewPanel } from "@/components/review/review-panel";
import { StageTracker } from "@/components/review/stage-tracker";
import { Badge } from "@/components/ui/badge";
import { ensureAccount } from "@/db/ensure-account";
import { emailsPerDollar, stageIndex } from "@/lib/review";
import { priceOf } from "@/server/billing/charge";
import { getCampaign, getCampaignReview, listCampaignLeads, previewCampaignEmail } from "@/server/gateway";
import { NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Campaign" };

const STATUS: Record<string, string> = {
  discovery: "Finding leads",
  review: "Ready for review",
  outreach: "Sending",
  listening: "Paused",
  archived: "Archived",
  error: "Error",
};

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const campaignId = Number(id);
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  let campaign;
  try {
    campaign = await getCampaign(accountId, campaignId);
  } catch (error) {
    if (error instanceof NotFound) notFound();
    throw error;
  }

  const [leads, preview, review, emailPrice] = await Promise.all([
    listCampaignLeads(accountId, campaignId).catch(() => []),
    previewCampaignEmail(accountId, campaignId).catch(() => null),
    campaign.status === "review" ? getCampaignReview(accountId, campaignId).catch(() => null) : Promise.resolve(null),
    priceOf("email_send").catch(() => ({ customerUnitPriceMicros: 48_000 })),
  ]);

  return (
    <>
      <div className="mb-2">
        <Link href="/app/campaigns" className={`text-sm ${LINK}`}>
          ← Back to campaigns
        </Link>
      </div>
      <div className="flex items-center gap-3">
        <PageTitle>{campaign.name}</PageTitle>
        <Badge variant="outline">{STATUS[campaign.status ?? ""] ?? campaign.status ?? "Unknown"}</Badge>
      </div>
      <div className="mt-2">
        <StageTracker currentIndex={stageIndex(campaign.status)} />
      </div>

      <div className="mt-6 flex flex-col gap-6">
        {campaign.status === "review" && review && (
          <ReviewPanel
            campaignId={campaign.id}
            offer={campaign.definition.offer}
            leadsFound={review.counts.collectedLeads}
            previews={review.previews}
            firstSeenAt={review.firstSeenAt}
            autoManage={review.autoManage}
            perDollar={emailsPerDollar(emailPrice.customerUnitPriceMicros)}
            defaultBudget={review.chosenBudgetUsd}
          />
        )}
        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Controls</h2>
          <CampaignLifecycleControls campaignId={campaign.id} status={campaign.status} />
        </section>

        {preview?.emails?.[0]?.body && (
          <section className="rounded-[12px] border bg-card p-6">
            <h2 className="mb-2 text-base font-semibold">First email preview</h2>
            <p className="text-sm font-medium">{preview.emails[0].subject ?? "(No subject)"}</p>
            <pre className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{preview.emails[0].body}</pre>
          </section>
        )}

        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Targeting &amp; brief</h2>
          <CampaignSettingsForm campaignId={campaign.id} />
        </section>

        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Import leads</h2>
          <ImportLeadsForm campaignId={campaign.id} />
        </section>

        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Leads ({leads.length})</h2>
          {leads.length === 0 ? (
            <p className="text-sm text-muted-foreground">No leads in this campaign yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {leads.map((l) => (
                <li key={l.personId} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-medium">{l.name ?? l.email ?? l.personId}</span>
                    {l.companyName && <span className="text-muted-foreground"> · {l.companyName}</span>}
                  </div>
                  <Badge variant="outline">{l.status ?? "pending"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
