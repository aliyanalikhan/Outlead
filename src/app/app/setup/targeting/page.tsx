import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { TargetingForm } from "@/components/setup/targeting-form";
import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { InternalTargetingForm } from "@/components/setup/internal-setup-forms";
import { ensureAccount } from "@/db/ensure-account";
import { getCampaign } from "@/server/gateway";
import { isInternalProvider } from "@/server/internal/config";
import { listInternalCampaigns } from "@/server/internal/service";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Targeting" };
export const maxDuration = 60;

export default async function TargetingPage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const sp = await searchParams;

  if (isInternalProvider()) {
    const campaigns = await listInternalCampaigns(accountId);
    const active = campaigns.find((c) => c.id === sp.campaign) ?? campaigns[0];
    return (
      <>
        <PageTitle>Targeting</PageTitle>
        {campaigns.length > 1 && (
          <nav className="mb-4 flex flex-wrap gap-1.5 text-xs">
            {campaigns.map((c) => (
              <Link
                key={c.id}
                href={`/app/setup/targeting?campaign=${c.id}`}
                className={`rounded-md border px-2.5 py-1 ${c.id === active?.id ? "border-foreground bg-foreground text-background" : "bg-card"}`}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        )}
        {!active ? (
          <p className="text-sm text-muted-foreground">
            <Link href="/app/campaigns/new" className={LINK}>
              Create a campaign first →
            </Link>
          </p>
        ) : (
          <section className="max-w-[720px] rounded-[12px] border bg-card p-6">
            <InternalTargetingForm
              key={active.id}
              campaignId={active.id}
              offer={active.offer}
              targetingBrief={active.targetingBrief}
              instructions={active.instructions}
            />
          </section>
        )}
      </>
    );
  }

  const context = await loadSetupContext(accountId, sp.campaign);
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
