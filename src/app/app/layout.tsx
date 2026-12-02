import { eq } from "drizzle-orm";
import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { MobileTopBar } from "@/components/app-shell/mobile-top-bar";
import { FormAlert } from "@/components/auth/auth-ui";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts } from "@/db/schema";
import { requireUser } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth only: layouts do not re-run on navigation, so every page checks too.
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const [account] = await db
    .select({ status: accounts.status })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  return (
    <SidebarProvider style={{ "--sidebar-width": "240px" } as CSSProperties}>
      <AppSidebar name={user.name} email={user.email} />
      <SidebarInset className="min-w-0">
        <MobileTopBar />
        <div className="w-full max-w-[1024px] p-6 md:p-8">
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
