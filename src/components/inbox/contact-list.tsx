import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { Badge } from "@/components/ui/badge";
import { formatWhen } from "@/lib/format";

type Contact = {
  personId: string | null;
  campaignId: number | null;
  name: string | null;
  email: string | null;
  latestSubject: string | null;
  sentCount: number;
  replyCount: number;
  latestSentAt: string | null;
  latestReplyAt: string | null;
  needsReply: boolean;
  leadStatus: string | null;
  erased: boolean;
};

export function ContactList({ contacts }: { contacts: Contact[] }) {
  if (contacts.length === 0) return <p className="text-sm text-muted-foreground">No conversations here yet.</p>;
  return (
    <ul className="divide-y">
      {contacts.map((c, i) => (
        <li key={`${c.campaignId}:${c.personId}:${i}`} className="flex flex-wrap justify-between gap-2 py-3">
          <div className="min-w-0">
            {c.erased || !c.personId || !c.campaignId ? (
              <p className="text-sm text-muted-foreground">Removed at the contact&apos;s request</p>
            ) : (
              <Link href={`/app/inbox/${c.campaignId}/${c.personId}`} className={`font-medium break-words ${LINK}`}>
                {c.name ?? c.email ?? "Contact"}
              </Link>
            )}
            {c.latestSubject && <p className="text-sm break-words text-muted-foreground">{c.latestSubject}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {c.needsReply && <Badge>Needs reply</Badge>}
            {c.leadStatus && <Badge variant="outline">{c.leadStatus}</Badge>}
            <span>
              {c.sentCount} sent · {c.replyCount} {c.replyCount === 1 ? "reply" : "replies"}
            </span>
            <span className="font-mono">{formatWhen(c.latestReplyAt ?? c.latestSentAt)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
