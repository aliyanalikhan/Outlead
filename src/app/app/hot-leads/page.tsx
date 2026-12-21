import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { ensureAccount } from "@/db/ensure-account";
import { formatWhen } from "@/lib/format";
import { Busy } from "@/server/billing/charge";
import { listHotLeads } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { isInternalProvider } from "@/server/internal/config";
import { listInternalHotLeads } from "@/server/internal/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Hot leads" };

export default async function HotLeadsPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  if (isInternalProvider()) {
    const internal = await listInternalHotLeads(accountId);
    return (
      <>
        <PageTitle>Hot leads</PageTitle>
        <div className="rounded-[12px] border bg-card p-6">
          {internal.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hot leads yet.</p>
          ) : (
            <ul className="divide-y">
              {internal.map((h) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <Link href={`/app/inbox?tab=replied&open=${h.id}`} className={`font-medium ${LINK}`}>
                      {[h.firstName, h.lastName].filter(Boolean).join(" ") || h.email}
                    </Link>
                    {h.companyName && <span className="text-sm text-muted-foreground"> · {h.companyName}</span>}
                    {h.classificationReason && (
                      <p className="text-sm break-words text-muted-foreground">{h.classificationReason}</p>
                    )}
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatWhen(h.repliedAt?.toISOString() ?? null)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </>
    );
  }

  // NotFound: no ready project yet, so there are no leads either.
  const leads = await listHotLeads(accountId).catch((error) => {
    if (error instanceof NotFound) return [];
    if (error instanceof Busy || error instanceof GatewayError) return null;
    throw error;
  });

  return (
    <>
      <PageTitle>Hot leads</PageTitle>
      <div className="rounded-[12px] border bg-card p-6">
        {!leads ? (
          <FormAlert message="We couldn't load your hot leads. Please refresh in a moment." />
        ) : leads.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hot leads yet.</p>
        ) : (
          <ul className="divide-y">
            {leads.map((h) => (
              <li key={`${h.campaignId}:${h.personId}`} className="flex flex-wrap justify-between gap-2 py-3">
                <div className="min-w-0">
                  <Link href={`/app/inbox/${h.campaignId}/${h.personId}`} className={`font-medium ${LINK}`}>
                    {h.name ?? h.email ?? "Contact"}
                  </Link>
                  {h.companyName && <span className="text-sm text-muted-foreground"> · {h.companyName}</span>}
                  {h.whyHot && <p className="text-sm break-words text-muted-foreground">{h.whyHot}</p>}
                </div>
                <span className="font-mono text-xs text-muted-foreground">{formatWhen(h.repliedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
