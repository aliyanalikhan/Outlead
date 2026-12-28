import type { Metadata } from "next";
import { CreditForm, MarkupForm } from "@/components/admin/forms";
import { PageTitle } from "@/components/app-shell/page-title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toggleAccountStatusAction } from "@/server/admin/actions";
import { requireOwner } from "@/server/admin/auth";
import { getAdminOverview } from "@/server/admin/service";
import { monthlyBill } from "@/server/internal/usage";

export const metadata: Metadata = { title: "Admin" };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (micros: number) => usd.format(micros / 1_000_000);
// Unit prices can be fractions of a cent.
const unit = (micros: number) => `$${(micros / 1_000_000).toFixed(4)}`;

export default async function AdminPage() {
  await requireOwner();
  const data = await getAdminOverview();
  // What to invoice: this month and last month of each customer.
  const bills = new Map(
    await Promise.all(
      data.customers.map(
        async (c) => [c.accountId, await Promise.all([monthlyBill(c.accountId), monthlyBill(c.accountId, 1)])] as const,
      ),
    ),
  );
  // Rows come newest first, so the first one already in effect is the current price of its action.
  const now = new Date();
  const current = new Map<string, (typeof data.prices)[number]>();
  for (const p of data.prices) if (p.effectiveFrom <= now && !current.has(p.action)) current.set(p.action, p);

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
                <p className="text-xs font-medium">
                  Bill: this month {money(bills.get(c.accountId)![0].micros)} · last month{" "}
                  {money(bills.get(c.accountId)![1].micros)}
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
              <CreditForm accountId={c.accountId} email={c.email} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 rounded-[12px] border bg-card p-6">
        <h2 className="mb-1 text-base font-semibold">Pricing markup</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          A change applies to all customers at once. Below about 10%, payment fees can leave you selling at a loss.
        </p>
        <ul className="divide-y text-sm">
          {[...current.values()]
            .sort((a, b) => a.action.localeCompare(b.action))
            .map((p) => (
              <li key={p.action} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <span className="font-medium">{p.action.replaceAll("_", " ")}</span>
                  <p className="text-xs text-muted-foreground">
                    Cost {unit(p.expleeUnitCostMicros)} · Customer pays {unit(p.customerUnitPriceMicros)}
                  </p>
                </div>
                <MarkupForm action={p.action} percent={p.markupBps / 100} />
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}
