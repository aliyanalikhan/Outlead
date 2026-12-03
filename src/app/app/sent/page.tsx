import type { Metadata } from "next";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { ProjectState } from "@/components/overview/project-state";
import { SentTable } from "@/components/sent/sent-table";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { Busy } from "@/server/billing/charge";
import { listCampaignLeads } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Sent" };

const LIMIT = 50;

export default async function SentPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; offset?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadSetupContext(accountId, sp.campaign);
  if (context.state === "locked") return <LockedSection slug="sent" />;
  if (context.state === "project") {
    return (
      <>
        <PageTitle>Sent</PageTitle>
        <ProjectState project={context.project} available={context.available} />
      </>
    );
  }
  if (context.state === "busy") {
    return (
      <>
        <PageTitle>Sent</PageTitle>
        <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
      </>
    );
  }

  const { campaigns, selected } = context;
  const offset = /^\d{1,7}$/.test(sp.offset ?? "") ? Number(sp.offset) : 0;
  let result;
  let problem = "";
  if (selected) {
    try {
      result = await listCampaignLeads(accountId, selected, { limit: LIMIT, offset });
    } catch (error) {
      if (!(error instanceof Busy || error instanceof GatewayError || error instanceof NotFound)) throw error;
      problem = error instanceof GatewayError ? error.message : "We're busy right now. Please refresh in a moment.";
    }
  }

  return (
    <>
      <PageTitle>Sent</PageTitle>
      <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/sent" />
      <div className="rounded-[12px] border bg-card p-6">
        {!selected ? (
          <p className="text-sm text-muted-foreground">No campaigns yet.</p>
        ) : result ? (
          <SentTable leads={result.leads} campaignId={selected} />
        ) : (
          <FormAlert neutral message={problem} />
        )}
      </div>
      {selected && result && (
        <Pager
          offset={offset}
          limit={LIMIT}
          hasMore={result.hasMore}
          href={(o) => `/app/sent?campaign=${selected}&offset=${o}`}
        />
      )}
    </>
  );
}
