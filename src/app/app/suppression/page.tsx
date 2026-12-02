import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { SuppressionForm } from "@/components/suppression/suppression-form";
import { ensureAccount } from "@/db/ensure-account";
import { listSuppressionLists } from "@/server/gateway";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Do not contact" };

export default async function SuppressionPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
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
