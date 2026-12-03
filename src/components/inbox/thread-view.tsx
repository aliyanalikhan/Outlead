import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { LeadStatusForm, ReplyForm } from "@/components/inbox/thread-controls";
import { Badge } from "@/components/ui/badge";
import { formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { getThread } from "@/server/gateway";

const BLOCKED: Record<string, string> = {
  unsubscribe: "This contact unsubscribed, so you can't reply.",
  no_reply: "You can reply once this contact writes back.",
};

/** Messages, reply box and lead card. `stacked` puts everything in one column, for the drawer. */
export function ThreadView({
  campaignId,
  personId,
  thread,
  stacked = false,
}: {
  campaignId: number;
  personId: string;
  thread: Awaited<ReturnType<typeof getThread>>;
  stacked?: boolean;
}) {
  const { lead } = thread;
  const details = [
    ["Email", lead.email],
    ["Title", lead.jobTitle],
    ["Company", lead.companyName],
    ["Country", lead.country],
    ["Phone", lead.phone],
  ].filter(([, value]) => value);

  return (
    <div className={cn("grid gap-6", !stacked && "lg:grid-cols-[2fr_1fr]")}>
      <div className="flex min-w-0 flex-col gap-4">
        {thread.messages.map((m) => (
          <article
            key={m.id}
            className={cn("rounded-xl p-4", m.type === "reply" ? "border-l-2 border-[#0a7f53] bg-sidebar-accent" : "border bg-card")}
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
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{m.bodyText}</p>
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
        <div className="rounded-xl border border-foreground bg-card p-4">
          {thread.canReply ? (
            <ReplyForm campaignId={campaignId} personId={personId} />
          ) : (
            <FormAlert neutral message={BLOCKED[thread.replyBlockedReason ?? ""] ?? "You can't reply to this contact."} />
          )}
        </div>
      </div>

      <aside className={cn("flex h-fit min-w-0 flex-col gap-4 rounded-xl border bg-card p-5", stacked && "order-first")}>
        <h2 className="text-sm font-semibold">Lead</h2>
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
  );
}
