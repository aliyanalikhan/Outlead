import { and, eq, ne } from "drizzle-orm";
import { TopNav } from "@/components/app-shell/top-nav";
import { FormAlert } from "@/components/auth/auth-ui";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, expleeProjects, wallets } from "@/db/schema";
import { requireUser } from "@/server/session";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth only: layouts do not re-run on navigation, so every page checks too.
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const [[account], [wallet], [project]] = await Promise.all([
    db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, accountId)),
    db.select().from(wallets).where(eq(wallets.accountId, accountId)),
    db
      .select({ domain: expleeProjects.domain })
      .from(expleeProjects)
      .where(and(eq(expleeProjects.accountId, accountId), ne(expleeProjects.status, "failed")))
      .limit(1),
  ]);
  const availableMicros = Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0));
  const creditLabel = usd.format(availableMicros / 1_000_000);
  return (
    <div className="app-theme flex min-h-svh flex-col bg-background text-foreground">
      <TopNav name={user.name} email={user.email} domain={project?.domain ?? null} creditLabel={creditLabel} />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-9 md:px-6">
        {account?.status === "suspended" && (
          <div className="mb-6">
            <FormAlert message="Your account is suspended. You can view your data and billing history, but sending, replies, searches and top-ups are off. Contact support." />
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
