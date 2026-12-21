import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { SampleEmails } from "@/components/review/sample-emails";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { EmailForm } from "@/components/setup/email-form";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { MyCopyPanel } from "@/components/setup/my-copy-panel";
import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { InternalStepForm } from "@/components/setup/internal-setup-forms";
import { ensureAccount } from "@/db/ensure-account";
import { getCampaign, getMyCopy, previewCampaignEmail } from "@/server/gateway";
import { isInternalProvider } from "@/server/internal/config";
import { getInternalCampaignDetail, listInternalCampaigns } from "@/server/internal/service";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";
import { profileBlock, splitInstructions } from "@/server/setup/instructions";
import { getProfile } from "@/server/setup/profile";

export const metadata: Metadata = { title: "Email sequence" };
// Saving runs a content check that can take a minute.
export const maxDuration = 120;

const CARD = "rounded-[12px] border bg-card p-6";

export default async function EmailSequencePage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const sp = await searchParams;

  if (isInternalProvider()) {
    const campaigns = await listInternalCampaigns(accountId);
    const active = campaigns.find((c) => c.id === sp.campaign) ?? campaigns[0];
    const detail = active ? await getInternalCampaignDetail(accountId, active.id) : null;
    return (
      <>
        <PageTitle>Email sequence</PageTitle>
        {campaigns.length > 1 && (
          <nav className="mb-4 flex flex-wrap gap-1.5 text-xs">
            {campaigns.map((c) => (
              <Link
                key={c.id}
                href={`/app/setup/email?campaign=${c.id}`}
                className={`rounded-md border px-2.5 py-1 ${c.id === active?.id ? "border-foreground bg-foreground text-background" : "bg-card"}`}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        )}
        {!active || !detail ? (
          <p className="text-sm text-muted-foreground">
            <Link href="/app/campaigns/new" className={LINK}>
              Create a campaign first →
            </Link>
          </p>
        ) : (
          <div className="flex max-w-[720px] flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Customize your follow-up steps. Your company profile and targeting details are automatically applied when
              AI personalization is enabled.
            </p>
            {detail.steps.map((s) => (
              <InternalStepForm
                key={s.id}
                campaignId={active.id}
                stepNumber={s.stepNumber}
                delayDays={s.delayDays}
                subjectTemplate={s.subjectTemplate}
                bodyTemplate={s.bodyTemplate}
                useAi={s.useAiPersonalization}
              />
            ))}
          </div>
        )}
      </>
    );
  }

  const context = await loadSetupContext(accountId, sp.campaign);
  if (context.state !== "ready") return <SetupFallback context={context} slug="setup-email" title="Email sequence" />;

  const { campaigns, selected } = context;
  const [profile, campaign, myCopy, preview] = selected
    ? await Promise.all([
        getProfile(accountId),
        orNull(getCampaign(accountId, selected)),
        orNull(getMyCopy(accountId, selected)),
        orNull(previewCampaignEmail(accountId, selected)),
      ])
    : [null, null, null, null];
  const touches = campaign?.followups.maxTouches;
  const delay = campaign?.followups.delayDays;

  return (
    <>
      <PageTitle>Email sequence</PageTitle>
      <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/setup/email" />
      {!selected ? (
        <p className="text-sm text-muted-foreground">Campaigns appear here after the analysis.</p>
      ) : !campaign || !profile ? (
        <FormAlert message={LOAD_FAILED} />
      ) : (
        <div className="flex max-w-[720px] flex-col gap-6">
          <section aria-label="Instructions" className={CARD}>
            <EmailForm
              key={selected}
              campaignId={selected}
              ownInstructions={splitInstructions(campaign.brief.instructions).customInstructions}
              followupInstructions={campaign.brief.followupInstructions ?? ""}
              language={campaign.brief.language ?? "auto"}
              profileChars={profileBlock(profile).length}
              followups={
                touches
                  ? `Up to ${touches} emails per lead${delay ? `, ${delay} days apart` : ""}.`
                  : "Follow-up timing is set automatically."
              }
            />
          </section>
          <section aria-labelledby="copy-title" className={CARD}>
            <h2 id="copy-title" className="mb-3 text-base font-semibold">
              My copy
            </h2>
            {myCopy ? (
              // Switching the source loads the other copy's text.
              <MyCopyPanel key={`${selected}:${myCopy.source}`} campaignId={selected} {...myCopy} />
            ) : (
              <FormAlert message={LOAD_FAILED} />
            )}
          </section>
          <section aria-labelledby="preview-title" className={CARD}>
            <h2 id="preview-title" className="mb-3 text-base font-semibold">
              Preview
            </h2>
            {preview ? (
              <SampleEmails emails={preview.emails} />
            ) : (
              <p className="text-sm text-muted-foreground">We couldn&apos;t build a preview just now.</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
