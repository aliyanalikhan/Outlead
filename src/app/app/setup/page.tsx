import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { SampleEmails } from "@/components/review/sample-emails";
import { AutoReplyForm } from "@/components/setup/auto-reply-form";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { CompanyForm } from "@/components/setup/company-form";
import { EmailForm } from "@/components/setup/email-form";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { MyCopyPanel } from "@/components/setup/my-copy-panel";
import { ScheduleForm } from "@/components/setup/schedule-form";
import { TargetingForm } from "@/components/setup/targeting-form";
import { ensureAccount } from "@/db/ensure-account";
import { getAutoReply, getCampaign, getMyCopy, previewCampaignEmail } from "@/server/gateway";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";
import { profileBlock, splitInstructions } from "@/server/setup/instructions";
import { getProfile } from "@/server/setup/profile";

export const metadata: Metadata = { title: "Setup" };
// Saving runs a content check that can take a minute.
export const maxDuration = 120;

const CARD = "rounded-xl border bg-card p-5";
const SECTIONS = [
  ["profile", "Company profile"],
  ["targeting", "Targeting"],
  ["schedule", "Sending schedule"],
  ["replies", "Auto-replies"],
  ["emails", "Email sequence"],
] as const;

function Section({ index, children }: { index: number; children: React.ReactNode }) {
  const [id, title] = SECTIONS[index];
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28">
      <p className="font-mono text-xs tracking-[0.06em] text-muted-foreground">0{index + 1}</p>
      <h2 id={`${id}-title`} className="mt-1.5 mb-4 text-2xl font-medium tracking-[-0.03em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadSetupContext(accountId, (await searchParams).campaign);
  if (context.state !== "ready") return <SetupFallback context={context} slug="setup" title="Setup" />;

  const { campaigns, selected } = context;
  const [profile, campaign, myCopy, preview, settings] = await Promise.all([
    getProfile(accountId),
    selected ? orNull(getCampaign(accountId, selected)) : null,
    selected ? orNull(getMyCopy(accountId, selected)) : null,
    selected ? orNull(previewCampaignEmail(accountId, selected)) : null,
    orNull(getAutoReply(accountId)),
  ]);
  const d = campaign?.definition;
  const touches = campaign?.followups.maxTouches;
  const delay = campaign?.followups.delayDays;
  const missing = selected ? (
    <FormAlert message={LOAD_FAILED} />
  ) : (
    <p className="text-sm text-muted-foreground">Campaigns appear here after the analysis.</p>
  );

  return (
    <div className="mx-auto grid max-w-[1032px] gap-12 pb-24 lg:grid-cols-[minmax(0,1fr)_200px]">
      <div className="flex min-w-0 flex-col gap-14">
        <div>
          <PageTitle>Setup</PageTitle>
          <p className="-mt-4 mb-4 text-sm text-muted-foreground">
            Your company profile and auto-replies apply everywhere. Targeting, schedule and emails belong to the campaign
            you pick.
          </p>
          <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/setup" />
        </div>

        <Section index={0}>
          <div className={CARD}>
            {selected && !campaign && <FormAlert message={LOAD_FAILED} />}
            <CompanyForm
              key={selected}
              campaignId={campaign ? selected : null}
              profile={profile}
              ownChars={campaign ? splitInstructions(campaign.brief.instructions).customInstructions.length : 0}
            />
          </div>
        </Section>

        <Section index={1}>
          {selected && campaign && d ? (
            <div className={CARD}>
              <TargetingForm
                key={selected}
                campaignId={selected}
                editable={campaign.targetingEditable}
                values={{
                  offer: d.offer ?? "",
                  customerProblem: d.customerProblem ?? "",
                  targetRole: d.targetRole ?? "",
                  targetGeography: d.targetGeography ?? "",
                  targetCompanySize: d.targetCompanySize ?? "",
                  positiveCriteria: d.positiveCriteria.join("\n"),
                  negativeCriteria: d.negativeCriteria.join("\n"),
                  exampleClients: d.exampleClients.join("\n"),
                }}
              />
            </div>
          ) : (
            missing
          )}
        </Section>

        <Section index={2}>
          {selected && campaign ? (
            <div className={CARD}>
              <ScheduleForm key={selected} campaignId={selected} {...campaign.schedule} />
            </div>
          ) : (
            missing
          )}
        </Section>

        <Section index={3}>
          {settings ? (
            <div className={CARD}>
              <AutoReplyForm {...settings} />
            </div>
          ) : (
            <FormAlert message={LOAD_FAILED} />
          )}
        </Section>

        <Section index={4}>
          {selected && campaign ? (
            <div className="flex flex-col gap-4">
              <div className={CARD}>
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
              </div>
              <div className={CARD}>
                <h3 className="mb-3 text-sm font-semibold">My copy</h3>
                {myCopy ? (
                  // Switching the source loads the other copy's text.
                  <MyCopyPanel key={`${selected}:${myCopy.source}`} campaignId={selected} {...myCopy} />
                ) : (
                  <FormAlert message={LOAD_FAILED} />
                )}
              </div>
              <div className={CARD}>
                <h3 className="mb-3 text-sm font-semibold">Preview</h3>
                {preview ? (
                  <SampleEmails emails={preview.emails} />
                ) : (
                  <p className="text-sm text-muted-foreground">We couldn&apos;t build a preview just now.</p>
                )}
              </div>
            </div>
          ) : (
            missing
          )}
        </Section>
      </div>

      <nav aria-label="On this page" className="sticky top-24 hidden flex-col gap-0.5 self-start border-l pl-4 text-sm lg:flex">
        <span className="mb-2 font-mono text-[11px] tracking-[0.06em] text-muted-foreground">ON THIS PAGE</span>
        {SECTIONS.map(([id, title]) => (
          <a key={id} href={`#${id}`} className="py-1 hover:underline">
            {title}
          </a>
        ))}
      </nav>
    </div>
  );
}
