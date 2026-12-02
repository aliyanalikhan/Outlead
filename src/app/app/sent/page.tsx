import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { SentTable } from "@/components/sent/sent-table";
import { ensureAccount } from "@/db/ensure-account";
import { listCampaignLeads, listCampaigns } from "@/server/gateway";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Sent" };

export default async function SentPage({
  searchParams,
}: {
  searchParams: Promise<{ campaignId?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  const campaigns = await listCampaigns(accountId).catch(() => []);
  const selectedId = sp.campaignId ? Number(sp.campaignId) : campaigns[0]?.id;

  let leads: Awaited<ReturnType<typeof listCampaignLeads>> = [];
  let unavailable = false;
  if (selectedId) {
    try {
      leads = await listCampaignLeads(accountId, selectedId);
    } catch {
      unavailable = true;
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Sent</PageTitle>
        {campaigns.length > 0 && (
          <nav className="flex flex-wrap gap-3 text-sm">
            {campaigns.map((c) => (
              <Link
                key={c.id}
                href={`/app/sent?campaignId=${c.id}`}
                className={c.id === selectedId ? "font-semibold underline" : LINK}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        )}
      </div>

      <div className="mt-6 rounded-[12px] border bg-card p-6">
        {!selectedId ? (
          <p className="text-sm text-muted-foreground">No campaigns yet.</p>
        ) : unavailable ? (
          <FormAlert neutral message="Sent leads are not available for this campaign right now." />
        ) : (
          <SentTable leads={leads} campaignId={selectedId} />
        )}
      </div>
    </>
  );
}
