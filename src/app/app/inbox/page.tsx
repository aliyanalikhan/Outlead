import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { LINK } from "@/components/auth/auth-ui";
import { Conversations } from "@/components/inbox/conversations";
import { InternalThread, leadName } from "@/components/inbox/internal-thread";
import { ThreadView } from "@/components/inbox/thread-view";
import { AutoRefresh } from "@/components/outreach/forms";
import { ProjectState } from "@/components/overview/project-state";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { orNull } from "@/components/setup/fallback";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { parseOpen } from "@/lib/open-thread";
import { getThread, listInbox } from "@/server/gateway";
import { isInternalProvider } from "@/server/internal/config";
import { getReplyState } from "@/server/internal/reply";
import { getInternalLeadWithMessages, listInternalInbox } from "@/server/internal/service";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Inbox" };

const TABS = [
  { key: "need_reply", label: "Needs reply" },
  { key: "replied", label: "Replied" },
  { key: "sent", label: "Sent" },
] as const;
const LIMIT = 50;

const EMPTY = {
  need_reply: ["You're all caught up", "Replies waiting for your answer appear here. Answering clears them."],
  replied: ["No answered conversations yet", "Conversations move here after you answer them."],
  sent: ["No emails sent yet", "Emails appear here once a campaign starts sending."],
} as const;

function Tabs({ tab, href }: { tab: string; href: (next: { tab: string }) => string }) {
  return (
    <nav aria-label="Inbox tabs" className="flex flex-wrap items-center gap-1.5 text-xs">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={href({ tab: t.key })}
          aria-current={t.key === tab ? "page" : undefined}
          className={`rounded-md border px-2.5 py-1 ${t.key === tab ? "border-foreground bg-foreground text-background" : "bg-card"}`}
        >
          {t.label}
        </Link>
      ))}
      <Link href="/app/hot-leads" className={`ml-auto ${LINK}`}>
        Hot leads
      </Link>
    </nav>
  );
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; offset?: string; campaign?: string; open?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "need_reply";

  const offset = /^\d{1,7}$/.test(sp.offset ?? "") ? Number(sp.offset) : 0;

  if (isInternalProvider()) {
    // No auto-select: after a send the row leaves "Needs reply" and the thread must not jump to another lead.
    const openId = z.guid().safeParse(sp.open).data ?? null;
    const [result, thread] = await Promise.all([
      listInternalInbox(accountId, tab, { offset, limit: LIMIT }),
      openId ? getInternalLeadWithMessages(accountId, openId) : null,
    ]);
    // Only the from string goes further: the mailbox row holds the encrypted password.
    const reply = thread ? await getReplyState(accountId, thread.lead, thread.messages) : null;
    const href = (next: { tab?: string; offset?: number }) =>
      `/app/inbox?tab=${next.tab ?? tab}&offset=${next.offset ?? 0}`;
    const [heading, body] = EMPTY[tab];

    return (
      <>
        <AutoRefresh seconds={60} />
        <Conversations
          title="Inbox"
          count={result.total}
          filters={<Tabs tab={tab} href={href} />}
          items={result.leads.map((l) => ({
            key: l.id,
            open: l.id,
            name: leadName(l),
            snippet:
              l.leadTag === "unsubscribe"
                ? "Unsubscribed"
                : l.status === "bounced"
                  ? "Bounced"
                  : l.latestReply !== null
                    ? (l.latestReply.trim().split("\n")[0] ?? "")
                    : [l.companyName, "no reply yet"].filter(Boolean).join(" · "),
            at:
              [l.repliedAt, l.lastSentAt]
                .flatMap((d) => d?.toISOString() ?? [])
                .sort()
                .at(-1) ?? null,
            marked: l.leadTag === "hot",
            markedLabel: "Hot",
          }))}
          empty={
            <>
              <p className="text-base font-medium text-foreground">{heading}</p>
              <p className="mt-1.5 mb-4 leading-normal">{body}</p>
              {tab === "need_reply" && (
                <Link
                  href={href({ tab: "sent" })}
                  className="inline-block rounded-[7px] border border-foreground px-3 py-[7px] font-medium text-foreground"
                >
                  See who replied →
                </Link>
              )}
              {tab === "sent" && (
                <Link href="/app/mailboxes" className={LINK}>
                  Go to Sending accounts
                </Link>
              )}
            </>
          }
          footer={<Pager offset={offset} limit={LIMIT} hasMore={result.hasMore} href={(o) => href({ offset: o })} />}
          open={openId}
          threadTitle={thread ? leadName(thread.lead) : "Conversation"}
          thread={
            thread && reply && <InternalThread {...thread} refusal={reply.refusal} from={reply.from} />
          }
          base={href({ offset })}
        />
      </>
    );
  }

  const context = await loadSetupContext(accountId, sp.campaign);
  if (context.state === "locked") return <LockedSection slug="inbox" />;
  if (context.state === "project") {
    return (
      <>
        <PageTitle>Inbox</PageTitle>
        <ProjectState project={context.project} available={context.available} />
      </>
    );
  }

  // Without a campaign in the address the inbox shows all of them.
  const campaignId = context.state === "ready" && sp.campaign ? (context.selected ?? undefined) : undefined;
  const open = parseOpen(sp.open);
  const [result, thread] = await Promise.all([
    context.state === "ready" ? orNull(listInbox(accountId, campaignId, { tab, limit: LIMIT, offset })) : null,
    // The gateway checks that the campaign belongs to this account.
    open ? orNull(getThread(accountId, open.campaignId, open.personId)) : null,
  ]);
  const href = (next: { tab?: string; offset?: number }) =>
    `/app/inbox?tab=${next.tab ?? tab}&offset=${next.offset ?? 0}${campaignId ? `&campaign=${campaignId}` : ""}`;

  return (
    <>
      <AutoRefresh seconds={60} />
      <Conversations
        title="Inbox"
        count={result?.total}
        filters={
          <>
            {context.state === "ready" && (
              <div className="[&_nav]:mb-0 [&_p]:mb-0">
                <CampaignPicker campaigns={context.campaigns} selected={campaignId ?? null} basePath="/app/inbox" allLabel="All campaigns" />
              </div>
            )}
            <Tabs tab={tab} href={href} />
          </>
        }
        items={(result?.contacts ?? []).map((c, i) => {
          const gone = c.erased || !c.personId || !c.campaignId;
          return {
            key: `${c.campaignId}:${c.personId}:${i}`,
            open: gone ? null : `${c.campaignId}:${c.personId}`,
            name: gone ? "Removed at the contact's request" : (c.name ?? c.email ?? "Contact"),
            snippet: c.latestSubject,
            at: c.latestReplyAt ?? c.latestSentAt,
            marked: c.needsReply,
          };
        })}
        problem={result ? undefined : "We couldn't load your inbox. Please refresh in a moment."}
        empty="No conversations here yet."
        footer={result && <Pager offset={offset} limit={LIMIT} hasMore={result.hasMore} href={(o) => href({ offset: o })} />}
        open={open && `${open.campaignId}:${open.personId}`}
        threadTitle={thread?.lead.name ?? thread?.lead.email ?? "Conversation"}
        thread={open && thread && <ThreadView campaignId={open.campaignId} personId={open.personId} thread={thread} />}
        base={href({ offset })}
      />
    </>
  );
}
