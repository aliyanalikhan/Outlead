import type { Metadata } from "next";
import Link from "next/link";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { LINK } from "@/components/auth/auth-ui";
import { Conversations } from "@/components/inbox/conversations";
import { AutoRefresh } from "@/components/outreach/forms";
import { ProjectState } from "@/components/overview/project-state";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { orNull } from "@/components/setup/fallback";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { parseOpen } from "@/lib/open-thread";
import { getThread, listInbox } from "@/server/gateway";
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

  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "need_reply";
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
        open={open}
        thread={thread}
        base={href({ offset })}
      />
    </>
  );
}
