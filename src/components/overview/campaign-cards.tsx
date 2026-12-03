import Link from "next/link";
import { statusLabel } from "@/lib/review";
import { cn } from "@/lib/utils";

type CampaignSummary = { id: number; name: string; status: string | null };
export type CampaignStats = {
  campaignId: number;
  emailsSent: number;
  replies: number;
  hotLeads: number;
  leadsPoolTotal: number;
  leadsPoolUsed: number;
};

export const StatusDot = ({ status }: { status: string | null }) => (
  <span
    aria-hidden
    className={cn(
      "size-1.5 shrink-0 rounded-full",
      status === "outreach" ? "bg-[#0a7f53]" : status === "review" || status === "error" ? "bg-[#d4a017]" : "bg-[#9a9a9a]",
    )}
  />
);

const replyRate = (s?: CampaignStats) =>
  s && s.emailsSent > 0 ? `${((s.replies / s.emailsSent) * 100).toFixed(1)}%` : "0%";

export function CampaignCards({ campaigns, stats = [] }: { campaigns: CampaignSummary[]; stats?: CampaignStats[] }) {
  if (campaigns.length === 0) {
    return <p className="text-sm text-muted-foreground">Suggested campaigns appear here after the analysis.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {campaigns.map((c) => {
        const s = stats.find((x) => x.campaignId === c.id);
        const contacted = s && s.leadsPoolTotal > 0 ? Math.min(100, Math.round((s.leadsPoolUsed / s.leadsPoolTotal) * 100)) : 0;
        return (
          <li key={c.id}>
            <Link href={`/app/campaigns/${c.id}`} className="block h-full rounded-xl border bg-card p-4 hover:border-foreground">
              <span className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold break-words">{c.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <StatusDot status={c.status} />
                  {statusLabel(c.status)}
                </span>
              </span>
              <span className="mt-4 grid grid-cols-3">
                {[
                  ["Sent", (s?.emailsSent ?? 0).toLocaleString("en-US")],
                  ["Reply", replyRate(s)],
                  ["Hot", (s?.hotLeads ?? 0).toLocaleString("en-US")],
                ].map(([label, value]) => (
                  <span key={label}>
                    <span className="block font-mono text-[11px] text-muted-foreground uppercase">{label}</span>
                    <span className="mt-0.5 block text-lg font-medium">{value}</span>
                  </span>
                ))}
              </span>
              <span className="mt-3.5 block h-[3px] rounded bg-secondary" aria-hidden>
                <span className="block h-[3px] rounded bg-foreground" style={{ width: `${contacted}%` }} />
              </span>
              <span className="mt-1.5 block text-xs text-muted-foreground">{contacted}% of leads contacted</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
