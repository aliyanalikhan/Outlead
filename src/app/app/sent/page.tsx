import type { Metadata } from "next";
import Link from "next/link";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { ProjectState } from "@/components/overview/project-state";
import { Conversations } from "@/components/inbox/conversations";
import { ThreadView } from "@/components/inbox/thread-view";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { orNull } from "@/components/setup/fallback";
import { Badge } from "@/components/ui/badge";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { formatWhen } from "@/lib/format";
import { Busy } from "@/server/billing/charge";
import { parseOpen } from "@/lib/open-thread";
import { getThread, listCampaignLeads } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { isInternalProvider } from "@/server/internal/config";
import { listInternalInbox } from "@/server/internal/service";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Sent" };

const LIMIT = 50;

export default async function SentPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; offset?: string; open?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  if (isInternalProvider()) {
    const { leads: sent } = await listInternalInbox(accountId, "sent", { limit: 100 });
    return (
      <>
        <PageTitle>Sent</PageTitle>
        <div className="divide-y rounded-[12px] border bg-card">
          {sent.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No sent emails yet.</p>
          ) : (
            sent.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 text-sm">
                <div className="min-w-0">
                  <Link href={`/app/inbox?tab=sent&open=${l.id}`} className={`font-medium ${LINK}`}>
                    {l.email}
                  </Link>
                  {l.companyName && <span className="text-muted-foreground"> · {l.companyName}</span>}
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={l.leadTag === "hot" ? "default" : "outline"}>{l.leadTag ?? l.status}</Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatWhen((l.repliedAt ?? l.lastSentAt)?.toISOString() ?? null)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </>
    );
  }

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

  const open = parseOpen(sp.open);
  // The gateway checks that the campaign belongs to this account.
  const thread = open ? await orNull(getThread(accountId, open.campaignId, open.personId)) : null;
  const href = (o: number) => `/app/sent?campaign=${selected ?? ""}&offset=${o}`;

  return (
    <Conversations
      title="Sent"
      count={result?.total}
      filters={
        <div className="[&_nav]:mb-0 [&_p]:mb-0">
          <CampaignPicker campaigns={campaigns} selected={selected} basePath="/app/sent" />
        </div>
      }
      items={(result?.leads ?? []).map((l) => ({
        key: l.personId,
        open: l.erased ? null : `${selected}:${l.personId}`,
        name: l.erased ? "Removed at the contact's request" : (l.name ?? "Contact"),
        snippet: l.erased
          ? null
          : [
              l.replied ? "Replied" : l.bounced ? "Bounced" : l.unsubscribed ? "Unsubscribed" : "Waiting",
              `${l.emailsSent} sent`,
              l.lastReply ?? l.companyName,
            ]
              .filter(Boolean)
              .join(" · "),
        at: l.lastReplyAt ?? l.lastSentAt,
        marked: l.replied,
      }))}
      problem={problem || undefined}
      empty={selected ? "No sent emails in this campaign yet." : "No campaigns yet."}
      footer={selected && result && <Pager offset={offset} limit={LIMIT} hasMore={result.hasMore} href={href} />}
      open={open && `${open.campaignId}:${open.personId}`}
      threadTitle={thread?.lead.name ?? thread?.lead.email ?? "Conversation"}
      thread={open && thread && <ThreadView campaignId={open.campaignId} personId={open.personId} thread={thread} />}
      base={href(offset)}
    />
  );
}
