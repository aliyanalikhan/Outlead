import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { FindLeadsButton } from "@/components/outreach/campaign-controls";
import { Badge } from "@/components/ui/badge";
import { statusLabel } from "@/lib/review";

type CampaignSummary = { id: number; name: string; status: string | null };

export function CampaignCards({
  campaigns,
  counts = {},
}: {
  campaigns: CampaignSummary[];
  /** Leads collected per campaign id, where known. */
  counts?: Record<number, number>;
}) {
  if (campaigns.length === 0) {
    return <p className="text-sm text-muted-foreground">Suggested campaigns appear here after the analysis.</p>;
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {campaigns.map((c) => (
        <li key={c.id} className="flex flex-col gap-3 rounded-[12px] border bg-card p-5">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/app/campaigns/${c.id}`} className={`font-medium break-words ${LINK}`}>
              {c.name}
            </Link>
            <Badge variant={c.status === "outreach" ? "default" : "secondary"}>{statusLabel(c.status)}</Badge>
          </div>
          {counts[c.id] !== undefined && (
            <p className="text-sm text-muted-foreground">
              <span className="font-mono">{counts[c.id].toLocaleString("en-US")}</span> leads found
            </p>
          )}
          {c.status === "discovery" ? (
            <FindLeadsButton campaignId={c.id} />
          ) : (
            <Link href={`/app/campaigns/${c.id}`} className={`text-sm ${LINK}`}>
              {c.status === "review" ? "Review leads" : "Open"}
              <span className="sr-only"> {c.name}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
