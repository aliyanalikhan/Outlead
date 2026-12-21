import type { Metadata } from "next";
import Link from "next/link";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { CampaignTable } from "@/components/overview/campaign-table";
import { ProjectState } from "@/components/overview/project-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ensureAccount } from "@/db/ensure-account";
import { getCustomerAnalytics } from "@/server/analytics/service";
import { Busy } from "@/server/billing/charge";
import { listCampaigns } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import { setInternalCampaignStatusAction } from "@/server/internal/actions";
import { isInternalProvider } from "@/server/internal/config";
import { listInternalCampaigns } from "@/server/internal/service";
import { syncOnVisit } from "@/server/outreach/visit";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Campaigns" };
export const maxDuration = 60;

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  if (isInternalProvider()) {
    const internal = await listInternalCampaigns(accountId);
    return (
      <>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <PageTitle>Campaigns</PageTitle>
          <Button asChild size="sm">
            <Link href="/app/campaigns/new">New campaign</Link>
          </Button>
        </div>
        {internal.length === 0 ? (
          <div className="rounded-[12px] border bg-card p-6 text-sm text-muted-foreground">
            No campaigns yet.{" "}
            <Link href="/app/campaigns/new" className={LINK}>
              Create your first AI-suggested campaign →
            </Link>
          </div>
        ) : (
          <div className="divide-y rounded-[12px] border bg-card">
            {internal.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/app/campaigns/${c.id}`} className={`font-medium ${LINK}`}>
                      {c.name}
                    </Link>
                    <Badge variant={c.status === "active" ? "default" : "outline"}>{c.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {c.counts.total} leads · {c.counts.pending} ready · {c.counts.contacted} contacted ·{" "}
                    {c.counts.replied} replied ({c.counts.hot} hot) · {c.counts.bounced} bounced
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/app/campaigns/${c.id}`}>Open</Link>
                  </Button>
                  <form action={setInternalCampaignStatusAction}>
                    <input type="hidden" name="campaignId" value={c.id} />
                    <input
                      type="hidden"
                      name="status"
                      value={c.status === "active" ? "paused" : "active"}
                    />
                    <Button type="submit" size="sm" variant={c.status === "active" ? "outline" : "default"}>
                      {c.status === "active" ? "Pause" : "Start sending"}
                    </Button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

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
