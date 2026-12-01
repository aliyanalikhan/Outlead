import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { MobileTopBar } from "@/components/app-shell/mobile-top-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireUser } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth only: layouts do not re-run on navigation, so every page checks too.
  const user = await requireUser();
  return (
    <SidebarProvider style={{ "--sidebar-width": "240px" } as CSSProperties}>
      <AppSidebar name={user.name} email={user.email} />
      <SidebarInset className="min-w-0">
        <MobileTopBar />
        <div className="w-full max-w-[1024px] p-6 md:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
