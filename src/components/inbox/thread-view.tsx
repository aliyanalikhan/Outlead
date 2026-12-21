import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { LeadStatusForm, ReplyForm } from "@/components/inbox/thread-controls";
import { formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { getThread } from "@/server/gateway";
import { sendReplyAction } from "@/server/inbox/actions";

const BLOCKED: Record<string, string> = {
  unsubscribe: "This contact unsubscribed, so you can't reply.",
  no_reply: "You can reply once this contact writes back.",
};

/**
 * Messages and reply box, with the lead card beside them.
 * Renders two cells: the parent is a `lg:grid-cols-[minmax(0,1fr)_250px]` grid.
 */
export function ThreadLayout({
  messages,
  composer,
  aside,
}: {
  messages: React.ReactNode;
  composer: React.ReactNode;
  aside: React.ReactNode;
}) {
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col lg:col-start-1">
        <div className="flex flex-1 flex-col gap-[18px] p-[22px] leading-[1.65]">{messages}</div>
        <div className="mx-[18px] mb-[18px]">{composer}</div>
      </div>
      <aside className="min-w-0 border-t border-[#eeeeec] bg-[#fbfbfa] p-[18px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:border-t-0 lg:border-l">
        {aside}
      </aside>
    </>
  );
}

export function MessageCard({
  inbound,
  sender,
  detail,
  date,
  subject,
  body,
  children,
}: {
  inbound: boolean;
  sender: string;
  detail: string;
  date: string;
  subject: string | null;
  body: string | null;
  children?: React.ReactNode;
}) {
  return (
    <article className={cn("rounded-[10px] border border-[#eeeeec] px-[18px] py-4", inbound && "bg-[#fbfbfa]")}>
      <div className="mb-2.5 flex items-baseline justify-between gap-3 text-[12.5px]">
        <span className="min-w-0 wrap-anywhere">
          <b className="font-semibold">{sender}</b> <span className="text-muted-foreground">{detail}</span>
        </span>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{date}</span>
      </div>
      {subject && <p className="mb-2 font-semibold break-words">{subject}</p>}
      <p className="break-words whitespace-pre-wrap">{body}</p>
      {children}
    </article>
  );
}

export function ThreadView({
  campaignId,
  personId,
  thread,
}: {
  campaignId: number;
  personId: string;
  thread: Awaited<ReturnType<typeof getThread>>;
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
    <ThreadLayout
      messages={thread.messages.map((m) => (
        <MessageCard
          key={m.id}
          inbound={m.type === "reply"}
          sender={m.fromEmail ?? "Unknown"}
          detail={`to ${m.toEmail ?? "Unknown"}`}
          date={formatWhen(m.at)}
          subject={m.subject}
          body={m.bodyText}
        >
          {m.attachments.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-[#eeeeec] pt-2 text-xs">
              {m.attachments.map((a) => (
                <a key={a.id} href={`/api/attachments/${campaignId}/${personId}/${a.id}`} className={LINK}>
                  {a.filename ?? "Attachment"}
                </a>
              ))}
            </div>
          )}
        </MessageCard>
      ))}
      composer={
        thread.canReply ? (
          <ReplyForm action={sendReplyAction} fields={{ campaignId, personId }} />
        ) : (
          <FormAlert neutral message={BLOCKED[thread.replyBlockedReason ?? ""] ?? "You can't reply to this contact."} />
        )
      }
      aside={
        <div className="flex flex-col gap-4">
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
        </div>
      }
    />
  );
}
