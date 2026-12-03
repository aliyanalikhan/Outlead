import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { ProjectState } from "@/components/overview/project-state";
import { ensureAccount } from "@/db/ensure-account";
import { Busy } from "@/server/billing/charge";
import { listCampaigns } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import { syncOnVisit } from "@/server/outreach/visit";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Campaigns" };
export const maxDuration = 60;

export default async function CampaignsPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  await syncOnVisit(accountId);
  const context = await loadFeatureContext(accountId);
  if (context.state === "locked") return <LockedSection slug="campaigns" />;
  if (context.state === "project") {
    return (
      <>
        <PageTitle>Campaigns</PageTitle>
        <ProjectState project={context.project} available={context.available} />
      </>
    );
  }
  const campaigns = await listCampaigns(accountId).catch((error) => {
    if (error instanceof Busy || error instanceof GatewayError) return null;
    throw error;
  });

  // The design always has one campaign open beside the list.
  const first = campaigns?.find((c) => c.status !== "archived") ?? campaigns?.[0];
  if (first) redirect(`/app/campaigns/${first.id}`);

  return (
    <>
      <PageTitle>Campaigns</PageTitle>
      {campaigns ? (
        <p className="text-sm text-muted-foreground">Suggested campaigns appear here after the analysis.</p>
      ) : (
        <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
      )}
    </>
  );
}
