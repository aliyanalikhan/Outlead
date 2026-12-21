import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { ThreadView } from "@/components/inbox/thread-view";
import { Badge } from "@/components/ui/badge";
import { ensureAccount } from "@/db/ensure-account";
import { Busy } from "@/server/billing/charge";
import { getThread } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Conversation" };

export default async function ThreadPage({ params }: { params: Promise<{ campaignId: string; personId: string }> }) {
  const { campaignId: rawCampaign, personId } = await params;
  const campaignId = Number(rawCampaign);
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const back = (
    <p className="mb-2">
      <Link href="/app/inbox" className={`text-sm ${LINK}`}>
        ← Back to inbox
      </Link>
    </p>
  );

  let thread;
  try {
    thread = await getThread(accountId, campaignId, personId);
  } catch (error) {
    if (error instanceof NotFound) notFound();
    if (!(error instanceof Busy || error instanceof GatewayError)) throw error;
    return (
      <>
        {back}
        <PageTitle>Conversation</PageTitle>
        <FormAlert message="We couldn't load this conversation. Please refresh in a moment." />
      </>
    );
  }
  const { lead } = thread;

  return (
    <>
      {back}
      <div className="flex flex-wrap items-baseline gap-3">
        <PageTitle>{lead.name ?? lead.email ?? "Contact"}</PageTitle>
        {thread.latestIntent && <Badge variant="outline">{thread.latestIntent.replaceAll("_", " ")}</Badge>}
      </div>
      <div className="grid overflow-hidden rounded-[10px] border bg-card lg:grid-cols-[minmax(0,1fr)_250px]">
        <ThreadView campaignId={campaignId} personId={personId} thread={thread} />
      </div>
    </>
  );
}
