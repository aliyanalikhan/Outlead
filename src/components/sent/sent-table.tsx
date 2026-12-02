import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { Badge } from "@/components/ui/badge";

export type SentLeadRow = {
  personId: string;
  name: string | null;
  email: string | null;
  companyName: string | null;
  emailsSent: number;
  lastSentAt: string | null;
  replied: boolean;
  status: string | null;
};

export function SentTable({ leads, campaignId }: { leads: SentLeadRow[]; campaignId: number }) {
  if (leads.length === 0) {
    return <p className="text-sm text-muted-foreground">No sent leads in this campaign yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-2 pr-4 font-medium">Lead</th>
            <th className="py-2 pr-4 font-medium">Company</th>
            <th className="py-2 pr-4 font-medium">Sent</th>
            <th className="py-2 pr-4 font-medium">Replied</th>
            <th className="py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y border-t">
          {leads.map((l) => (
            <tr key={l.personId}>
              <td className="py-3 pr-4 font-medium">
                <Link href={`/app/inbox/${campaignId}/${l.personId}`} className={LINK}>
                  {l.name ?? l.email ?? l.personId}
                </Link>
              </td>
              <td className="py-3 pr-4 text-muted-foreground">{l.companyName ?? "—"}</td>
              <td className="py-3 pr-4">{l.emailsSent}</td>
              <td className="py-3 pr-4">{l.replied ? "Yes" : "No"}</td>
              <td className="py-3">
                <Badge variant="outline">{l.status ?? "sent"}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
