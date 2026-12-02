import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { Badge } from "@/components/ui/badge";

export type OverviewCampaign = {
  id: number;
  name: string;
  status: string | null;
};

const NEXT_STEP: Record<string, string> = {
  discovery: "Finding leads — check back soon",
  review: "Ready for review — approve to start",
  outreach: "Sending — view leads & replies",
  listening: "Paused — resume or edit",
  archived: "Archived",
};

export function CampaignCards({ campaigns }: { campaigns: OverviewCampaign[] }) {
  if (campaigns.length === 0) {
    return <p className="text-sm text-muted-foreground">No campaigns yet.</p>;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {campaigns.map((c) => (
        <Link
          key={c.id}
          href={`/app/campaigns/${c.id}`}
          className="flex flex-col gap-2 rounded-[12px] border bg-card p-5 transition-colors hover:bg-muted/40"
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`font-medium ${LINK}`}>{c.name}</span>
            <Badge variant="outline">{c.status ?? "unknown"}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">{NEXT_STEP[c.status ?? ""] ?? "View campaign"}</p>
        </Link>
      ))}
    </div>
  );
}
