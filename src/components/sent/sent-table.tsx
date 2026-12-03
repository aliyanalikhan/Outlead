import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { Badge } from "@/components/ui/badge";
import { formatWhen } from "@/lib/format";

export type SentLeadRow = {
  personId: string;
  name: string | null;
  jobTitle: string | null;
  companyName: string | null;
  emailsSent: number;
  firstSentAt: string | null;
  lastSentAt: string | null;
  replied: boolean;
  bounced: boolean;
  unsubscribed: boolean;
  lastReply: string | null;
  erased: boolean;
};

export function SentTable({ leads, campaignId }: { leads: SentLeadRow[]; campaignId: number }) {
  if (leads.length === 0) {
    return <p className="text-sm text-muted-foreground">No sent emails in this campaign yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            {["Lead", "Emails sent", "First sent", "Last sent", "Status"].map((h) => (
              <th key={h} className="py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y border-t">
          {leads.map((l) =>
            l.erased ? (
              <tr key={l.personId}>
                <td colSpan={5} className="py-3 text-muted-foreground">
                  Removed at the contact&apos;s request
                </td>
              </tr>
            ) : (
              <tr key={l.personId} className="align-top">
                <td className="py-3 pr-4">
                  <Link href={`/app/inbox/${campaignId}/${l.personId}`} className={`font-medium ${LINK}`}>
                    {l.name ?? "Contact"}
                  </Link>
                  <p className="text-muted-foreground">{[l.jobTitle, l.companyName].filter(Boolean).join(" · ")}</p>
                </td>
                <td className="py-3 pr-4 font-mono">{l.emailsSent}</td>
                <td className="py-3 pr-4 font-mono">{formatWhen(l.firstSentAt)}</td>
                <td className="py-3 pr-4 font-mono">{formatWhen(l.lastSentAt)}</td>
                <td className="py-3">
                  <div className="flex flex-wrap gap-1">
                    {l.replied && <Badge>Replied</Badge>}
                    {l.bounced && <Badge variant="destructive">Bounced</Badge>}
                    {l.unsubscribed && <Badge variant="outline">Unsubscribed</Badge>}
                    {!l.replied && !l.bounced && !l.unsubscribed && <Badge variant="secondary">Waiting</Badge>}
                  </div>
                  {l.lastReply && <p className="mt-1 max-w-[240px] truncate text-muted-foreground">{l.lastReply}</p>}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
