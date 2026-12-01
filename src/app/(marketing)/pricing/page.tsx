import type { Metadata } from "next";
import { TopUp } from "@/components/billing/top-up";
import { ensureAccount } from "@/db/ensure-account";
import { paddleConfig } from "@/server/paddle-config";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Pricing" };

export default async function PricingPage() {
  const config = paddleConfig();
  const session = await getSession();
  const accountId = session ? await ensureAccount(session.user.id) : undefined;
  return (
    <div className="mx-auto max-w-[800px] px-4 py-16 sm:px-6 md:py-24">
      <h1 className="mb-2 text-center text-2xl leading-[30px] font-semibold">Pay as you go</h1>
      <p className="mb-8 text-center text-base text-muted-foreground">Top up your balance for searches, lookups and emails.</p>
      <div className="rounded-[12px] border bg-card p-6">
        <TopUp {...config} email={session?.user.email} accountId={accountId} />
      </div>
    </div>
  );
}
