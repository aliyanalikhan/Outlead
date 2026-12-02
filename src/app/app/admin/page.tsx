import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toggleAccountStatusAction } from "@/server/admin/actions";
import { requireOwner } from "@/server/admin/auth";
import { getAdminOverview } from "@/server/admin/service";

export const metadata: Metadata = { title: "Admin" };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (micros: number) => usd.format(micros / 1_000_000);

export default async function AdminPage() {
  await requireOwner();
  const data = await getAdminOverview();

  return (
    <>
      <PageTitle>Owner console</PageTitle>

      <section className="mt-6 rounded-[12px] border bg-card p-6">
        <h2 className="mb-2 text-base font-semibold">Master provider account</h2>
        {data.master ? (
          <p className="text-sm">
            Balance: <strong>{usd.format(data.master.balance_usd ?? 0)}</strong> · Send status:{" "}
            <strong>{data.master.send_status ?? "unknown"}</strong>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Unable to read master balance.</p>
        )}
      </section>

      <section className="mt-6 rounded-[12px] border bg-card p-6">
        <h2 className="mb-3 text-base font-semibold">Customers ({data.customers.length})</h2>
        <ul className="divide-y text-sm">
          {data.customers.map((c) => (
            <li key={c.accountId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <span className="font-medium">{c.email}</span>{" "}
                <Badge variant="outline">{c.status}</Badge>
                {c.hasDrift && <Badge variant="destructive">Drift</Badge>}
                <p className="text-xs text-muted-foreground">
                  Balance {money(c.balanceMicros)} · Held {money(c.heldMicros)} · Debt {money(c.debtMicros)} ·
                  Margin {money(c.marginMicros)}
                </p>
              </div>
              <form action={toggleAccountStatusAction}>
                <input type="hidden" name="accountId" value={c.accountId} />
                <input
                  type="hidden"
                  name="status"
                  value={c.status === "active" ? "suspended" : "active"}
                />
                <Button type="submit" variant="outline" size="sm">
                  {c.status === "active" ? "Suspend" : "Restore"}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
