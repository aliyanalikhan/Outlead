import Link from "next/link";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { ReplyForm } from "@/components/inbox/thread-controls";
import { MessageCard, ThreadLayout } from "@/components/inbox/thread-view";
import { formatWhen } from "@/lib/format";
import { sendInternalReplyAction } from "@/server/internal/actions";
import type { getReplyState } from "@/server/internal/reply";
import type { getInternalLeadWithMessages } from "@/server/internal/service";

type Thread = NonNullable<Awaited<ReturnType<typeof getInternalLeadWithMessages>>>;
type ReplyState = Awaited<ReturnType<typeof getReplyState>>;

export const leadName = (l: {
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  email: string;
}) => [l.firstName, l.lastName].filter(Boolean).join(" ") || l.companyName || l.email;

const ACCOUNTS = { href: "/app/mailboxes", label: "Sending accounts" };
const FIX: Partial<Record<NonNullable<ReplyState["refusal"]>["kind"], { href: string; label: string }>> = {
  blocked: { href: "/app/suppression", label: "View do-not-contact list" },
  account_removed: ACCOUNTS,
  account_error: ACCOUNTS,
};

/** One internal conversation: messages, the reply box or why there is none, and the lead card. */
export function InternalThread({
  lead,
  messages,
  campaign,
  refusal,
  from,
}: Thread & { refusal: ReplyState["refusal"]; from: string | null }) {
  const name = leadName(lead);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  const status =
    refusal?.kind === "unsubscribed"
      ? "Unsubscribed"
      : refusal?.kind === "bounced"
        ? "Bounced"
        : lead.answeredAt
          ? "Replied"
          : lead.status === "replied"
            ? "Needs reply"
            : lead.status === "contacted" || lead.status === "pending"
              ? "Waiting"
              : "Sequence finished";
  // The first step is the opening email; the rest are follow-ups.
  const total = Math.max(0, campaign.steps - 1);
  const sent = Math.min(total, Math.max(0, lead.currentStep - 1));
  const stopped = sent < total && !lead.nextSendAt;
  const facts = [
    ["Status", status],
    ["Campaign", campaign.name],
    ["Email", lead.email],
    ["Website", lead.website],
    ["Follow-ups", `${sent} of ${total} sent${stopped ? " · stopped" : ""}`],
  ].filter(([, value]) => value);
  const fix = refusal && FIX[refusal.kind];

  return (
    <ThreadLayout
      messages={
        <>
          {messages.map((m) => (
            <MessageCard
              key={m.id}
              inbound={m.direction === "inbound"}
              sender={m.direction === "inbound" ? name : m.fromEmail}
              detail={m.direction === "inbound" ? m.fromEmail : `to ${m.toEmail}`}
              date={formatWhen(m.sentAt.toISOString())}
              subject={m.subject}
              body={m.bodyText}
            />
          ))}
          {!refusal && lead.status === "contacted" && lead.nextSendAt && (
            <div className="flex items-center gap-2.5 text-[12.5px] text-muted-foreground">
              <span className="h-px flex-1 bg-[#eeeeec]" />
              <span className="text-center">Sending this stops the scheduled follow-ups for this lead.</span>
              <span className="h-px flex-1 bg-[#eeeeec]" />
            </div>
          )}
        </>
      }
      composer={
        refusal ? (
          <div className="flex flex-col gap-2">
            <FormAlert neutral message={refusal.message} />
            {fix && (
              <Link href={fix.href} className={`self-start ${LINK}`}>
                {fix.label}
              </Link>
            )}
          </div>
        ) : (
          from && <ReplyForm key={lead.id} action={sendInternalReplyAction} fields={{ leadId: lead.id }} from={from} />
        )
      }
      aside={
        <>
          <span className="grid size-10 place-items-center rounded-full bg-[#e7e7e5] font-mono text-[13px] font-medium">
            {initials}
          </span>
          <h2 className="mt-2.5 text-[15px] leading-[1.2] font-semibold break-words">{name}</h2>
          <p className="break-words text-muted-foreground">
            {[lead.jobTitle, lead.companyName].filter(Boolean).join(" at ")}
          </p>
          <dl className="text-[12.5px]">
            {facts.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2.5 border-b border-[#eeeeec] py-2.5">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 text-right font-medium break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      }
    />
  );
}
