import type { Metadata } from "next";
import Link from "next/link";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { ReplyBoard } from "@/components/inbox/reply-board";
import { ReplyDrawer } from "@/components/inbox/reply-drawer";
import { ThreadView } from "@/components/inbox/thread-view";
import { AutoRefresh } from "@/components/outreach/forms";
import { ProjectState } from "@/components/overview/project-state";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { orNull } from "@/components/setup/fallback";
import { ensureAccount } from "@/db/ensure-account";
import { parseOpen } from "@/lib/board";
import { getThread, listInbox } from "@/server/gateway";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Replies" };
export const maxDuration = 60;

// shortcut: the board shows the newest 100 of each list; add paging once accounts outgrow that.
const LIMIT = 100;

export default async function RepliesPage({
  searchParams,
}: {
  searchParams: Promise<{ campaign?: string; open?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadSetupContext(accountId, sp.campaign);
  if (context.state === "locked") return <LockedSection slug="inbox" />;
  if (context.state === "project") {
    return (
      <>
        <PageTitle>Replies</PageTitle>
        <ProjectState project={context.project} available={context.available} />
      </>
    );
  }

  const ready = context.state === "ready" ? context : null;
  // Without a campaign in the address the board shows all of them.
  const campaignId = ready && sp.campaign ? (ready.selected ?? undefined) : undefined;
  const open = parseOpen(sp.open);
  const [waiting, answered, thread] = await Promise.all([
    ready ? orNull(listInbox(accountId, campaignId, { tab: "need_reply", limit: LIMIT })) : null,
    ready ? orNull(listInbox(accountId, campaignId, { tab: "replied", limit: LIMIT })) : null,
    // The gateway checks that the campaign belongs to this account.
    open ? orNull(getThread(accountId, open.campaignId, open.personId)) : null,
  ]);
  const contacts = [
    ...new Map(
      [...(waiting?.contacts ?? []), ...(answered?.contacts ?? [])].map((c) => [`${c.campaignId}:${c.personId}`, c]),
    ).values(),
  ].sort((a, b) => (b.latestReplyAt ?? "").localeCompare(a.latestReplyAt ?? ""));
  const base = campaignId ? `/app/inbox?campaign=${campaignId}` : "/app/inbox";

  return (
    <>
      <AutoRefresh seconds={60} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <PageTitle>Replies</PageTitle>
          <p className="-mt-4 text-sm text-muted-foreground">
            Every lead who wrote back, by where they are in the deal. Click a card to read the thread.
          </p>
        </div>
        <Link href="/app/hot-leads" className={`text-sm ${LINK}`}>
          Hot leads
        </Link>
      </div>
      <div className="mt-5">
        {ready && <CampaignPicker campaigns={ready.campaigns} selected={campaignId ?? null} basePath="/app/inbox" allLabel="All campaigns" />}
      </div>
      {waiting && answered ? (
        <>
          <ReplyBoard
            contacts={contacts}
            campaignNames={new Map(ready?.campaigns.map((c) => [c.id, c.name]))}
            href={(value) => `${base}${campaignId ? "&" : "?"}open=${value}`}
          />
          {(waiting.hasMore || answered.hasMore) && (
            <p className="mt-3 text-sm text-muted-foreground">Showing the newest replies only.</p>
          )}
        </>
      ) : (
        <FormAlert message="We couldn't load your replies. Please refresh in a moment." />
      )}
      {open && (
        <ReplyDrawer title={thread?.lead.name ?? thread?.lead.email ?? "Conversation"} closeHref={base}>
          {thread ? (
            <ThreadView campaignId={open.campaignId} personId={open.personId} thread={thread} stacked />
          ) : (
            <FormAlert message="We couldn't load this conversation. Please refresh in a moment." />
          )}
        </ReplyDrawer>
      )}
    </>
  );
}
