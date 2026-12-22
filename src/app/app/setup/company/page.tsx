import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { CompanyForm } from "@/components/setup/company-form";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { InternalProfileForm } from "@/components/setup/internal-setup-forms";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { companyProfiles } from "@/db/schema";
import { getCampaign } from "@/server/gateway";
import { isInternalProvider } from "@/server/internal/config";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";
import { splitInstructions, suggestProfile } from "@/server/setup/instructions";
import { findProfile, getProfile } from "@/server/setup/profile";

export const metadata: Metadata = { title: "Company profile" };
// Saving runs a content check that can take a minute.
export const maxDuration = 120;

export default async function CompanyProfilePage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  if (isInternalProvider()) {
    const [row] = await db.select().from(companyProfiles).where(eq(companyProfiles.accountId, accountId));
    const profile = row ?? { about: "", facts: "", avoid: "", meetingLink: "", postalAddress: "" };
    return (
      <>
        <PageTitle>Company profile</PageTitle>
        <p className="-mt-4 mb-6 max-w-[640px] text-sm text-muted-foreground">
          These facts guide AI campaign suggestions and every personalized email sent across your campaigns.
        </p>
        <section aria-label="Company facts" className="max-w-[720px] rounded-[12px] border bg-card p-6">
          <InternalProfileForm
            about={profile.about}
            facts={profile.facts}
            avoid={profile.avoid}
            meetingLink={profile.meetingLink}
            postalAddress={profile.postalAddress}
          />
        </section>
      </>
    );
  }

  const context = await loadSetupContext(accountId, (await searchParams).campaign);
  if (context.state !== "ready") {
    return <SetupFallback context={context} slug="setup-company" title="Company profile" />;
  }

  const { campaigns, selected } = context;
  const saved = await findProfile(accountId);
  const campaign = selected ? await orNull(getCampaign(accountId, selected)) : null;
  const suggested = !saved && campaign ? suggestProfile(campaign.definition) : null;
  const profile = saved ?? suggested ?? (await getProfile(accountId));

  return (
    <>
      <PageTitle>Company profile</PageTitle>
      <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/setup/company" />
      <div className="flex max-w-[720px] flex-col gap-4">
        {selected && !campaign && <FormAlert message={LOAD_FAILED} />}
        {suggested && <FormAlert neutral message="Filled in from your website analysis. Check it, then save." />}
        <section aria-label="Company facts" className="rounded-[12px] border bg-card p-6">
          <CompanyForm
            key={selected}
            campaignId={campaign ? selected : null}
            profile={profile}
            ownChars={campaign ? splitInstructions(campaign.brief.instructions).customInstructions.length : 0}
          />
        </section>
      </div>
    </>
  );
}
