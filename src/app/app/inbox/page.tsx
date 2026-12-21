import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { Conversations } from "@/components/inbox/conversations";
import { ReplyForm } from "@/components/inbox/thread-controls";
import { ThreadView } from "@/components/inbox/thread-view";
import { AutoRefresh } from "@/components/outreach/forms";
import { ProjectState } from "@/components/overview/project-state";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { orNull } from "@/components/setup/fallback";
import { Badge } from "@/components/ui/badge";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { formatWhen } from "@/lib/format";
import { parseOpen } from "@/lib/open-thread";
import { getThread, listInbox } from "@/server/gateway";
import { sendInternalReplyAction } from "@/server/internal/actions";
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

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; offset?: string; campaign?: string; open?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "need_reply";

  if (isInternalProvider()) {
    const { leads } = await listInternalInbox(accountId, tab);
    // No auto-select: after a send the row leaves "Needs reply" and the thread must not jump to another lead.
    const activeLeadId = z.guid().safeParse(sp.open).data;
    const thread = activeLeadId ? await getInternalLeadWithMessages(accountId, activeLeadId) : null;
    // Only the from string goes to the client: the mailbox row holds the encrypted password.
    const reply = thread ? await getReplyState(accountId, thread.lead, thread.messages) : null;

    return (
      <>
        <AutoRefresh seconds={60} />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <PageTitle>Inbox</PageTitle>
          <Link href="/app/hot-leads" className={`text-sm ${LINK}`}>
            Hot leads →
          </Link>
        </div>
        <nav aria-label="Inbox tabs" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/app/inbox?tab=${t.key}`}
              aria-current={t.key === tab ? "page" : undefined}
              className={`rounded-md border px-2.5 py-1 ${t.key === tab ? "border-foreground bg-foreground text-background" : "bg-card"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="divide-y rounded-[12px] border bg-card">
            {leads.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No conversations here yet.</p>
            ) : (
              leads.map((l) => {
                const selected = l.id === activeLeadId;
                return (
                  <Link
                    key={l.id}
                    href={`/app/inbox?tab=${tab}&open=${l.id}`}
                    className={`block px-4 py-3 text-sm ${selected ? "bg-muted/60" : "hover:bg-muted/30"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {[l.firstName, l.lastName].filter(Boolean).join(" ") || l.companyName || l.email}
                      </span>
                      {l.leadTag && <Badge variant={l.leadTag === "hot" ? "default" : "outline"}>{l.leadTag}</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{l.email}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatWhen((l.repliedAt ?? l.lastSentAt)?.toISOString() ?? null)}
                    </p>
                  </Link>
                );
              })
            )}
          </div>

          <div className="rounded-[12px] border bg-card p-5">
            {!thread ? (
              <p className="text-sm text-muted-foreground">Select a conversation to view messages.</p>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="border-b pb-3">
                  <h2 className="font-semibold">
                    {[thread.lead.firstName, thread.lead.lastName].filter(Boolean).join(" ") ||
                      thread.lead.companyName ||
                      thread.lead.email}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {thread.lead.email}
                    {thread.lead.companyName ? ` · ${thread.lead.companyName}` : ""}
                  </p>
                </div>
                {thread.messages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No messages logged yet.</p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {thread.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg border p-3 text-sm ${m.direction === "inbound" ? "bg-muted/40" : "bg-background"}`}
                      >
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {m.direction === "inbound" ? `Reply from ${m.fromEmail}` : `Sent from ${m.fromEmail}`}
                          </span>
                          <span>{formatWhen(m.sentAt.toISOString())}</span>
                        </div>
                        <p className="mb-1 text-xs font-medium">{m.subject}</p>
                        <p className="whitespace-pre-wrap text-sm">{m.bodyText}</p>
                      </div>
                    ))}
                  </div>
                )}
                {reply?.refusal ? (
                  <FormAlert neutral message={reply.refusal.message} />
                ) : (
                  reply && (
                    <ReplyForm
                      key={thread.lead.id}
                      action={sendInternalReplyAction}
                      fields={{ leadId: thread.lead.id }}
                      from={reply.from}
                    />
                  )
                )}
              </div>
            )}
          </div>
        </div>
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

  const offset = /^\d{1,7}$/.test(sp.offset ?? "") ? Number(sp.offset) : 0;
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
