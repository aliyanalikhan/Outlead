import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { BlockForm, RemoveButton } from "@/components/suppression/blocklist";
import { SuppressionForm } from "@/components/suppression/suppression-form";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { formatWhen } from "@/lib/format";
import { listSuppressionLists } from "@/server/gateway";
import { isInternalProvider } from "@/server/internal/config";
import { listBlocked } from "@/server/internal/suppression";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Do not contact" };

const REASONS: Record<string, string> = { manual: "Added by you", unsubscribe: "Unsubscribed", bounce: "Bounced" };
const PAGE_SIZE = 50;

async function Blocklist({ accountId, offset }: { accountId: string; offset: number }) {
  const { entries, total, hasMore } = await listBlocked(accountId, offset, PAGE_SIZE);
  return (
    <div className="mx-auto max-w-[860px]">
      <PageTitle>Do not contact</PageTitle>
      <p className="-mt-[18px] text-muted-foreground">We never email these addresses or domains.</p>
      <div className="mt-6 flex flex-col gap-6">
        <BlockForm />

        <section className="rounded-[10px] border bg-card">
          <div className="flex items-baseline gap-2 border-b border-[#eeeeec] px-5 py-[18px]">
            <h2 className="text-[15px] font-semibold">Blocked</h2>
            <span className="font-mono text-[11px] text-muted-foreground">{total}</span>
          </div>
          {total === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-base font-medium">Nothing is blocked yet</p>
              <p className="mt-1 text-muted-foreground">Add emails or domains above.</p>
            </div>
          ) : (
            <ul>
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-[#f3f3f1] px-5 py-3 last:border-b-0 md:grid md:grid-cols-[minmax(0,1fr)_130px_150px_90px] md:gap-x-4"
                >
                  <span className="w-full min-w-0 font-mono break-all md:w-auto">{entry.value}</span>
                  <span className="w-fit rounded-full border px-2 py-0.5 text-[12.5px]">{REASONS[entry.reason]}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatWhen(entry.createdAt.toISOString())}
                  </span>
                  <span className="ml-auto text-right">
                    {entry.reason === "manual" ? (
                      <RemoveButton id={entry.id} value={entry.value} />
                    ) : (
                      <span className="text-[12.5px] text-muted-foreground">Permanent</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <Pager offset={offset} limit={PAGE_SIZE} hasMore={hasMore} href={(next) => `/app/suppression?offset=${next}`} />
    </div>
  );
}

export default async function SuppressionPage({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (isInternalProvider()) {
    const { offset = "" } = await searchParams;
    return <Blocklist accountId={accountId} offset={/^\d{1,9}$/.test(offset) ? Number(offset) : 0} />;
  }
  const [people, companies] = await Promise.all([
    listSuppressionLists(accountId, "people").catch(() => []),
    listSuppressionLists(accountId, "companies").catch(() => []),
  ]);

  return (
    <>
      <PageTitle>Do not contact</PageTitle>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Add entries</h2>
          <SuppressionForm />
        </section>

        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Your lists</h2>
          {people.length === 0 && companies.length === 0 ? (
            <p className="text-sm text-muted-foreground">No do-not-contact lists yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {people.map((l) => (
                <li key={`p:${l.name}`} className="flex justify-between py-2">
                  <span>{l.name} (people)</span>
                  <span className="text-muted-foreground">{l.count}</span>
                </li>
              ))}
              {companies.map((l) => (
                <li key={`c:${l.name}`} className="flex justify-between py-2">
                  <span>{l.name} (companies)</span>
                  <span className="text-muted-foreground">{l.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
