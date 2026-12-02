import { and, eq, ne } from "drizzle-orm";
import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { MobileTopBar } from "@/components/app-shell/mobile-top-bar";
import { TopBar } from "@/components/app-shell/top-bar";
import { FormAlert } from "@/components/auth/auth-ui";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, expleeProjects, wallets } from "@/db/schema";
import { requireUser } from "@/server/session";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth only: layouts do not re-run on navigation, so every page checks too.
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const [account] = await db
    .select({ status: accounts.status })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const [project] = await db
    .select({ domain: expleeProjects.domain })
    .from(expleeProjects)
    .where(and(eq(expleeProjects.accountId, accountId), ne(expleeProjects.status, "failed")))
    .limit(1);
  const availableMicros = Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0));
  const creditLabel = usd.format(availableMicros / 1_000_000);
  // Cosmetic only: each feature page and the gateway still enforce credit and tenant checks.
  const unlocked = availableMicros > 0 || Boolean(project);
  return (
    <SidebarProvider style={{ "--sidebar-width": "240px" } as CSSProperties}>
      <AppSidebar name={user.name} email={user.email} unlocked={unlocked} />
      <SidebarInset className="min-w-0">
        <MobileTopBar creditLabel={creditLabel} />
        <TopBar domain={project?.domain ?? null} creditLabel={creditLabel} />
        <div className="w-full max-w-[1120px] p-6 md:p-8">
          {account?.status === "suspended" && (
            <div className="mb-6">
              <FormAlert message="Your account is suspended. You can view your data and billing history, but sending, replies, searches and top-ups are off. Contact support." />
            </div>
          )}
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
