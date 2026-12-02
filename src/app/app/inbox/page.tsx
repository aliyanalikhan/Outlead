import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { LINK } from "@/components/auth/auth-ui";
import { AutoRefresh } from "@/components/outreach/forms";
import { Badge } from "@/components/ui/badge";
import { ensureAccount } from "@/db/ensure-account";
import { listCampaigns, listInbox } from "@/server/gateway";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ needsReply?: string; campaignId?: string }>;
}) {
  const sp = await searchParams;
  const needsReplyOnly = sp.needsReply === "1";
  const campaignFilter = sp.campaignId ? Number(sp.campaignId) : undefined;

  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  const [items, campaigns] = await Promise.all([
    listInbox(accountId, campaignFilter).catch(() => []),
    listCampaigns(accountId).catch(() => []),
  ]);

  const filtered = needsReplyOnly ? items.filter((i) => i.needsReply) : items;

  return (
    <>
      <AutoRefresh seconds={60} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Inbox</PageTitle>
        <div className="flex items-center gap-3 text-sm">
          <Link
            href={needsReplyOnly ? "/app/inbox" : "/app/inbox?needsReply=1"}
            className={LINK}
          >
            {needsReplyOnly ? "Show all" : "Needs reply only"}
          </Link>
          {campaigns.length > 0 && (
            <div className="flex gap-2">
              {campaigns.map((c) => (
                <Link key={c.id} href={`/app/inbox?campaignId=${c.id}`} className={LINK}>
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-[12px] border bg-card p-6">
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No conversations yet.</p>
        ) : (
          <ul className="divide-y">
            {filtered.map((item) => (
              <li key={`${item.campaignId}:${item.personId}`} className="flex items-center justify-between py-3">
                <div>
                  <Link
                    href={`/app/inbox/${item.campaignId}/${item.personId}`}
                    className={`font-medium ${LINK}`}
                  >
                    {item.name ?? item.email ?? item.personId}
                  </Link>
                  {item.latestSubject && (
                    <p className="text-sm text-muted-foreground">{item.latestSubject}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {item.needsReply && <Badge>Needs reply</Badge>}
                  <span className="text-xs text-muted-foreground">
                    {item.replyCount} {item.replyCount === 1 ? "reply" : "replies"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
