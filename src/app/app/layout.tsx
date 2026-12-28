import { and, eq, ne } from "drizzle-orm";
import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { MobileTopBar } from "@/components/app-shell/mobile-top-bar";
import { TopBar } from "@/components/app-shell/top-bar";
import { FormAlert } from "@/components/auth/auth-ui";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { db } from "@/db";
import { isInternalProvider } from "@/server/internal/config";
import { monthlyBill } from "@/server/internal/usage";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, expleeProjects, wallets } from "@/db/schema";
import { listCampaigns } from "@/server/gateway";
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
      .select({ domain: expleeProjects.domain, status: expleeProjects.status })
      .from(expleeProjects)
      .where(and(eq(expleeProjects.accountId, accountId), ne(expleeProjects.status, "failed")))
      .limit(1),
  ]);
  const availableMicros = Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0));
  // Own engine: billed monthly per email sent, so there is no prepaid balance to show.
  const postpaid = isInternalProvider();
  const creditLabel = postpaid
    ? `This month: ${usd.format((await monthlyBill(accountId)).micros / 1_000_000)}`
    : `Credit: ${usd.format(availableMicros / 1_000_000)}`;
  const reservedLabel = !postpaid && wallet?.heldMicros ? usd.format(wallet.heldMicros / 1_000_000) : undefined;
  // Cosmetic only: each feature page and the gateway still enforce credit and tenant checks.
  const unlocked = postpaid || availableMicros > 0 || Boolean(project);
  // Only a shortcut list in the sidebar: any failed read just leaves it out.
  const campaigns =
    project?.status === "ready"
      ? (await listCampaigns(accountId).catch(() => [])).filter((c) => c.status !== "archived")
      : [];
  const shell = (
    <SidebarProvider className="app-theme" style={{ "--sidebar-width": "232px" } as CSSProperties}>
      <AppSidebar
        name={user.name}
        email={user.email}
        unlocked={unlocked}
        domain={project?.domain ?? null}
        creditLabel={creditLabel}
        reservedLabel={reservedLabel}
        campaigns={campaigns}
      />
      <SidebarInset className="min-w-0">
        <MobileTopBar creditLabel={creditLabel} reservedLabel={reservedLabel} />
        <TopBar domain={project?.domain ?? null} campaigns={campaigns} />
        <div className="w-full p-4 pb-16 text-[13.5px] md:p-7 md:pb-16">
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
  // Sample screens exist on a developer's machine only; no build contains them.
  if (process.env.NODE_ENV === "development") {
    const { SampleGate } = await import("@/components/sample/sample-gate");
    return (
      <SampleGate
        // Without an analysed company there is nothing of the account's own to show yet.
        enabled={!project && account?.status === "active"}
        name={user.name}
        email={user.email}
        creditLabel={creditLabel}
      >
        {shell}
      </SampleGate>
    );
  }
  return shell;
}
