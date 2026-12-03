import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { ScheduleForm } from "@/components/setup/schedule-form";
import { ensureAccount } from "@/db/ensure-account";
import { getCampaign } from "@/server/gateway";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Schedule" };
export const maxDuration = 60;

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadSetupContext(accountId, (await searchParams).campaign);
  if (context.state !== "ready") return <SetupFallback context={context} slug="setup-schedule" title="Schedule" />;

  const { campaigns, selected } = context;
  const campaign = selected ? await orNull(getCampaign(accountId, selected)) : null;

  return (
    <>
      <PageTitle>Schedule</PageTitle>
      <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/setup/schedule" />
      {!selected ? (
        <p className="text-sm text-muted-foreground">Campaigns appear here after the analysis.</p>
      ) : !campaign ? (
        <FormAlert message={LOAD_FAILED} />
      ) : (
        <section aria-label="Sending schedule" className="max-w-[480px] rounded-[12px] border bg-card p-6">
          <ScheduleForm key={selected} campaignId={selected} {...campaign.schedule} />
        </section>
      )}
    </>
  );
}
