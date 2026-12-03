import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { TargetingForm } from "@/components/setup/targeting-form";
import { ensureAccount } from "@/db/ensure-account";
import { getCampaign } from "@/server/gateway";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Targeting" };
export const maxDuration = 60;

export default async function TargetingPage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadSetupContext(accountId, (await searchParams).campaign);
  if (context.state !== "ready") return <SetupFallback context={context} slug="setup-targeting" title="Targeting" />;

  const { campaigns, selected } = context;
  const campaign = selected ? await orNull(getCampaign(accountId, selected)) : null;
  const d = campaign?.definition;

  return (
    <>
      <PageTitle>Targeting</PageTitle>
      <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/setup/targeting" />
      {!selected ? (
        <p className="text-sm text-muted-foreground">Campaigns appear here after the analysis.</p>
      ) : !campaign || !d ? (
        <FormAlert message={LOAD_FAILED} />
      ) : (
        <section aria-label="Targeting details" className="max-w-[720px] rounded-[12px] border bg-card p-6">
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
        </section>
      )}
    </>
  );
}
