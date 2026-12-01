"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-items";
import { UserMenu } from "./user-menu";

export function AppSidebar({ name, email }: { name: string; email: string }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="h-16 justify-center px-4">
        <Logo href="/app" className="self-start" />
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="App" className="flex flex-col gap-1 px-2">
          {navItems.map(({ slug, label, href, icon: Icon, locked }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={slug}
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpenMobile(false)}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg px-3 text-sm",
                  active ? "bg-sidebar-accent font-semibold text-primary" : "text-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
                {locked && (
                  <Lock className="ml-auto size-3.5 text-muted-foreground" role="img" aria-label="Locked" />
                )}
              </Link>
            );
          })}
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <UserMenu name={name} email={email} />
      </SidebarFooter>
    </Sidebar>
  );
}
