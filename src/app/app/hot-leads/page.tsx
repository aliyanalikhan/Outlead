import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { LINK } from "@/components/auth/auth-ui";
import { ensureAccount } from "@/db/ensure-account";
import { listHotLeads } from "@/server/gateway";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Hot leads" };

export default async function HotLeadsPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const leads = await listHotLeads(accountId).catch(() => []);

  return (
    <>
      <PageTitle>Hot leads</PageTitle>
      <div className="mt-6 rounded-[12px] border bg-card p-6">
        {leads.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hot leads yet.</p>
        ) : (
          <ul className="divide-y">
            {leads.map((h) => (
              <li key={`${h.campaignId}:${h.personId}`} className="flex items-center justify-between py-3">
                <div>
                  <Link href={`/app/inbox/${h.campaignId}/${h.personId}`} className={`font-medium ${LINK}`}>
                    {h.name ?? h.email ?? h.personId}
                  </Link>
                  {h.companyName && <span className="text-sm text-muted-foreground"> · {h.companyName}</span>}
                  {h.whyHot && <p className="text-sm text-muted-foreground">{h.whyHot}</p>}
                </div>
                {h.repliedAt && (
                  <span className="text-xs text-muted-foreground">
                    Replied {new Date(h.repliedAt).toLocaleDateString()}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
