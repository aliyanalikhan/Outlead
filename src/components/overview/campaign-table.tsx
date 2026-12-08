import Link from "next/link";
import { CampaignLifecycleControls, ResumeButton } from "@/components/outreach/campaign-controls";
import { statusLabel } from "@/lib/review";
import { cn } from "@/lib/utils";

type Campaign = { id: number; name: string; status: string | null };
type Stats = { campaignId: number; emailsSent: number; replies: number; hotLeads: number; collectedLeadsTotal: number };
const FILTERS = [
  ["active", "Active"],
  ["all", "All"],
  ["archived", "Archived"],
] as const;
const rate = (replies: number, sent: number) => (sent > 0 ? `${((replies / sent) * 100).toFixed(1)}%` : "0%");
const num = (n: number) => n.toLocaleString("en-US");
const CELL = "px-[18px] py-3 text-right font-mono";

export function StatusPill({ status }: { status: string | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 text-xs whitespace-nowrap">
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          status === "outreach" ? "bg-[#0a7f53]" : status === "review" || status === "error" ? "bg-[#d4a017]" : "bg-[#9a9a9a]",
        )}
      />
      {statusLabel(status)}
    </span>
  );
}

export function CampaignTable({
  campaigns,
  stats,
  show,
  href,
}: {
  campaigns: Campaign[];
  stats: Stats[];
  show: string | undefined;
  /** Address of this page with another filter. */
  href: (show: string) => string;
}) {
  const filter = FILTERS.find(([key]) => key === show)?.[0] ?? "active";
  const rows = campaigns
    .filter((c) => filter === "all" || (filter === "archived") === (c.status === "archived"))
    .map((c) => ({ ...c, s: stats.find((x) => x.campaignId === c.id) }));
  const total = (pick: (s: Stats) => number) => rows.reduce((sum, r) => sum + (r.s ? pick(r.s) : 0), 0);

  return (
    <section aria-labelledby="campaigns-title" className="overflow-x-auto rounded-[10px] border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-[18px] py-3.5">
        <h2 id="campaigns-title" className="flex items-center gap-2.5 font-semibold">
          Campaigns
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-normal">{campaigns.length}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="Campaign filter" className="flex gap-1 text-[12.5px]">
            {FILTERS.map(([key, label]) => (
              <Link
                key={key}
                href={href(key)}
                scroll={false}
                aria-current={key === filter ? "true" : undefined}
                className={cn("rounded-md px-2.5 py-1", key === filter ? "bg-muted font-medium" : "text-muted-foreground")}
              >
                {label}
              </Link>
            ))}
          </nav>
          <Link href="/app/campaigns/new" className="rounded-[7px] bg-foreground px-3.5 py-2 font-medium text-background">
            New campaign
          </Link>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="border-t px-[18px] py-4 text-muted-foreground">
          {campaigns.length === 0 ? "Suggested campaigns appear here after the analysis." : "No campaigns here."}
        </p>
      ) : (
        <table className="w-full min-w-[920px] text-left">
          <thead>
            <tr className="border-y bg-background text-xs text-muted-foreground">
              {["Name", "Status", "Leads", "Sent", "Reply rate", "Hot", "Actions"].map((h, i) => (
                <th key={h} scope="col" className={cn("px-[18px] py-2 font-normal", i > 1 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-background">
                <td className="px-[18px] py-3 font-medium">
                  <Link href={`/app/campaigns/${r.id}`} className="break-words hover:underline">
                    {r.name}
                  </Link>
                </td>
                <td className="px-[18px] py-3">
                  <StatusPill status={r.status} />
                </td>
                <td className={CELL}>{num(r.s?.collectedLeadsTotal ?? 0)}</td>
                <td className={CELL}>{num(r.s?.emailsSent ?? 0)}</td>
                <td className={CELL}>{rate(r.s?.replies ?? 0, r.s?.emailsSent ?? 0)}</td>
                <td className={CELL}>{num(r.s?.hotLeads ?? 0)}</td>
                <td className="px-[18px] py-3">
                  <div className="flex flex-wrap items-start justify-end gap-2">
                    {/* The server refuses a resume that was never approved and says so. */}
                    {r.status === "listening" && <ResumeButton campaignId={r.id} compact />}
                    <CampaignLifecycleControls campaignId={r.id} status={r.status} compact />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t bg-background font-medium">
              <td className="px-[18px] py-3">Total</td>
              <td className="px-[18px] py-3 font-normal text-muted-foreground">
                {rows.filter((r) => r.status === "outreach").length} of {rows.length} sending
              </td>
              <td className={CELL}>{num(total((s) => s.collectedLeadsTotal))}</td>
              <td className={CELL}>{num(total((s) => s.emailsSent))}</td>
              <td className={CELL}>{rate(total((s) => s.replies), total((s) => s.emailsSent))}</td>
              <td className={CELL}>{num(total((s) => s.hotLeads))}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
