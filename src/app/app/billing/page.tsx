import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { TopUp } from "@/components/billing/top-up";
import { CONTACT } from "@/components/legal/legal-page";
import { Button } from "@/components/ui/button";
import { TOPUP_ENABLED } from "@/content/pricing";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, wallets } from "@/db/schema";
import { billingFor } from "@/server/billing/access";
import { openBillingPortal } from "@/server/billing/portal-action";
import { paddleConfig } from "@/server/paddle-config";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Billing" };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string | string[] }>;
}) {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const [account] = await db
    .select({ status: accounts.status })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  const billing = await billingFor(user);
  const failed = (await searchParams).portal === "error";
  return (
    <>
      <PageTitle>Billing</PageTitle>
      <div className="flex flex-col gap-4 rounded-[12px] border bg-card p-6">
        {failed && (
          <FormAlert message="We couldn't open the billing portal. Please try again in a moment." />
        )}
        <div>
          <p className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Balance</p>
          <p className="text-2xl leading-[30px] font-semibold">
            {usd.format((wallet.balanceMicros - wallet.heldMicros) / 1_000_000)}
          </p>
          {wallet.heldMicros > 0 && (
            <p className="text-sm text-muted-foreground">
              {usd.format(wallet.heldMicros / 1_000_000)} more is reserved for campaigns and requests in
              progress.
            </p>
          )}
        </div>
        {TOPUP_ENABLED ? (
          <>
            <div>
              <h2 className="text-base font-semibold">Prepaid</h2>
              <p className="text-sm text-muted-foreground">
                Top up when you need to. Credits are non-refundable once purchased.
              </p>
            </div>
            <div className="border-t pt-4">
              {account?.status === "suspended" ? (
                <FormAlert neutral message="Top-ups are unavailable while your account is suspended." />
              ) : (
                <TopUp {...paddleConfig()} email={user.email} accountId={accountId} />
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">To add credit, contact {CONTACT}.</p>
        )}
        {billing && (
          <form action={openBillingPortal}>
            <Button type="submit" variant="outline">
              Manage billing and invoices
            </Button>
          </form>
        )}
      </div>
    </>
  );
}
