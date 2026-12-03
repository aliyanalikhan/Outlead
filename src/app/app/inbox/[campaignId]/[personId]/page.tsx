import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { LeadStatusForm, ReplyForm } from "@/components/inbox/thread-controls";
import { Badge } from "@/components/ui/badge";
import { ensureAccount } from "@/db/ensure-account";
import { formatWhen } from "@/lib/format";
import { Busy } from "@/server/billing/charge";
import { getThread } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Conversation" };

const BLOCKED: Record<string, string> = {
  unsubscribe: "This contact unsubscribed, so you can't reply.",
  no_reply: "You can reply once this contact writes back.",
};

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
  const details = [
    ["Email", lead.email],
    ["Title", lead.jobTitle],
    ["Company", lead.companyName],
    ["Country", lead.country],
    ["Phone", lead.phone],
  ].filter(([, value]) => value);

  return (
    <>
      {back}
      <div className="flex flex-wrap items-baseline gap-3">
        <PageTitle>{lead.name ?? lead.email ?? "Contact"}</PageTitle>
        {thread.latestIntent && <Badge variant="outline">{thread.latestIntent.replaceAll("_", " ")}</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          {thread.messages.map((m) => (
            <article
              key={m.id}
              className={`rounded-[12px] border p-5 ${m.type === "reply" ? "border-primary/40 bg-sidebar-accent" : "bg-card"}`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="break-all">
                  {m.fromEmail ?? "Unknown"} → {m.toEmail ?? "Unknown"}
                </span>
                <span className="flex items-center gap-2">
                  <span className="font-mono">{formatWhen(m.at)}</span>
                  {m.type && <Badge variant="outline">{m.type === "sent" ? "Sent" : "Reply"}</Badge>}
                </span>
              </div>
              {m.subject && <p className="mb-2 text-sm font-semibold break-words">{m.subject}</p>}
              <p className="text-sm break-words whitespace-pre-wrap">{m.bodyText}</p>
              {m.attachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 border-t pt-2 text-xs">
                  {m.attachments.map((a) => (
                    <a key={a.id} href={`/api/attachments/${campaignId}/${personId}/${a.id}`} className={LINK}>
                      {a.filename ?? "Attachment"}
                    </a>
                  ))}
                </div>
              )}
            </article>
          ))}
          <div className="rounded-[12px] border bg-card p-5">
            {thread.canReply ? (
              <ReplyForm campaignId={campaignId} personId={personId} />
            ) : (
              <FormAlert neutral message={BLOCKED[thread.replyBlockedReason ?? ""] ?? "You can't reply to this contact."} />
            )}
          </div>
        </div>

        <aside className="flex h-fit flex-col gap-4 rounded-[12px] border bg-card p-5">
          <h2 className="text-base font-semibold">Lead</h2>
          <dl className="flex flex-col gap-2 text-sm">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {!thread.erased && (
            <div className="border-t pt-4">
              <LeadStatusForm campaignId={campaignId} personId={personId} currentNote={lead.note} />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
