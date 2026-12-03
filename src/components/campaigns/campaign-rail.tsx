import Link from "next/link";
import { type CampaignStats, StatusDot } from "@/components/overview/campaign-cards";
import { statusLabel } from "@/lib/review";
import { cn } from "@/lib/utils";

export function CampaignRail({
  campaigns,
  stats,
  selected,
}: {
  campaigns: { id: number; name: string; status: string | null }[];
  stats: CampaignStats[];
  selected: number | null;
}) {
  return (
    <nav aria-label="Campaigns" className="min-w-0 border-b pb-4 lg:border-r lg:border-b-0 lg:pr-3.5 lg:pb-0">
      <p className="px-1.5 pb-3.5 text-[15px] font-semibold">Campaigns</p>
      <ul className="flex max-h-[320px] flex-col gap-1.5 overflow-y-auto lg:max-h-none">
        {campaigns.map((c) => {
          const s = stats.find((x) => x.campaignId === c.id);
          const active = c.id === selected;
          return (
            <li key={c.id}>
              <Link
                href={`/app/campaigns/${c.id}`}
                aria-current={active ? "page" : undefined}
                className={cn("block rounded-[9px] border px-3 py-2.5", active ? "border-border bg-card" : "border-transparent hover:bg-card")}
              >
                <span className="flex items-center justify-between gap-2 text-sm font-medium">
                  <span className="min-w-0 break-words">{c.name}</span>
                  <StatusDot status={c.status} />
                  <span className="sr-only">{statusLabel(c.status)}</span>
                </span>
                <span className="mt-1 flex gap-3 font-mono text-[11.5px] text-muted-foreground">
                  <span>{(s?.emailsSent ?? 0).toLocaleString("en-US")} sent</span>
                  <span>{(s?.hotLeads ?? 0).toLocaleString("en-US")} hot</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
