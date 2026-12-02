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
import { navItems, type NavItem } from "./nav-items";
import { UserMenu } from "./user-menu";

// /app is the parent of every section, so only an exact match counts for it.
const isActive = (pathname: string, href: string) =>
  pathname === href || (href !== "/app" && pathname.startsWith(`${href}/`));

export function AppSidebar({
  name,
  email,
  unlocked,
}: {
  name: string;
  email: string;
  unlocked: boolean;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  const link = ({ slug, label, href, icon: Icon, locked }: NavItem) => {
    const active = isActive(pathname, href);
    return (
      <Link
        key={slug}
        href={href}
        aria-current={active ? "page" : undefined}
        onClick={() => setOpenMobile(false)}
        className={cn(
          "flex h-9 items-center gap-2 rounded-lg px-3 text-sm",
          active
            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
            : "text-sidebar-foreground hover:bg-muted",
        )}
      >
        <Icon className="size-4" aria-hidden />
        {label}
        {locked && !unlocked && (
          <Lock className="ml-auto size-3.5 text-muted-foreground" role="img" aria-label="Locked" />
        )}
      </Link>
    );
  };

  const main = navItems.filter((item) => item.group === "main");
  const setup = navItems.filter((item) => item.group === "setup");
  const account = navItems.filter((item) => item.group === "account");

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="h-16 justify-center px-4">
        <Logo href="/app" className="self-start" />
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="App" className="flex flex-col gap-1 px-2">
          {main.map(link)}
          <p className="mt-4 mb-1 px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Setup
          </p>
          {setup.map(link)}
          <div className="mt-4 flex flex-col gap-1 border-t pt-4">{account.map(link)}</div>
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <UserMenu name={name} email={email} />
      </SidebarFooter>
    </Sidebar>
  );
}
