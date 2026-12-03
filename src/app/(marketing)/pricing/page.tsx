import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { FormAlert } from "@/components/auth/auth-ui";
import { TopUp } from "@/components/billing/top-up";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts } from "@/db/schema";
import { paddleConfig } from "@/server/paddle-config";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Pricing" };

export default async function PricingPage() {
  const config = paddleConfig();
  const session = await getSession();
  const accountId = session ? await ensureAccount(session.user.id) : undefined;
  const [account] = accountId
    ? await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId))
    : [];
  return (
    <div className="mx-auto max-w-[800px] px-4 py-16 sm:px-6 md:py-24">
      <h1 className="mb-2 text-center text-3xl font-semibold tracking-tight">Pay as you go</h1>
      <p className="mb-8 text-center text-base text-muted-foreground">Top up your balance for searches, lookups and emails.</p>
      <div className="rounded-[12px] border bg-card p-6">
        {account?.status === "suspended" ? (
          <FormAlert neutral message="Top-ups are unavailable while your account is suspended." />
        ) : (
          <TopUp {...config} email={session?.user.email} accountId={accountId} />
        )}
      </div>
    </div>
  );
}
