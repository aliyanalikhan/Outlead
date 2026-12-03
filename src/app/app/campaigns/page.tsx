import type { Metadata } from "next";
import Link from "next/link";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { CampaignTable } from "@/components/overview/campaign-table";
import { ProjectState } from "@/components/overview/project-state";
import { ensureAccount } from "@/db/ensure-account";
import { getCustomerAnalytics } from "@/server/analytics/service";
import { Busy } from "@/server/billing/charge";
import { listCampaigns } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import { syncOnVisit } from "@/server/outreach/visit";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Campaigns" };
export const maxDuration = 60;

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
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

  const analytics = await getCustomerAnalytics(accountId, "all");

  return (
    <>
      <PageTitle>Campaigns</PageTitle>
      <p className="-mt-4 mb-6 text-sm text-muted-foreground">
        Your daily budget is on the{" "}
        <Link href="/app" className={LINK}>
          Overview
        </Link>
        .
      </p>
      {campaigns ? (
        <CampaignTable campaigns={campaigns} stats={analytics.campaigns} show={show} href={(s) => `/app/campaigns?show=${s}`} />
      ) : (
        <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
      )}
    </>
  );
}
