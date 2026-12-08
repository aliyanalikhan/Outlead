"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, useSidebar } from "@/components/ui/sidebar";
import { TOPUP_ENABLED } from "@/content/pricing";
import { cn } from "@/lib/utils";
import { navItems, type NavItem } from "./nav-items";
import { UserMenu } from "./user-menu";

// /app is the parent of every section, so only an exact match counts for it.
const isActive = (pathname: string, href: string) =>
  pathname === href || (href !== "/app" && pathname.startsWith(`${href}/`));

const ROW = "flex min-h-8 items-center gap-2.5 rounded-md px-2.5 py-1 text-[13.5px]";
const ON = "bg-card font-medium shadow-[0_0_0_1px_var(--border),0_1px_2px_#0000000d]";
const OFF = "text-[#2a2a2a] hover:bg-muted";
const HEAD = "px-2.5 pt-4 pb-1.5 font-mono text-[10.5px] tracking-[0.07em] text-muted-foreground uppercase";
const TOP = ["overview", "inbox", "sent"];

export function AppSidebar({
  name,
  email,
  unlocked,
  domain,
  creditLabel,
  reservedLabel,
  campaigns,
}: {
  name: string;
  email: string;
  unlocked: boolean;
  domain: string | null;
  creditLabel: string;
  reservedLabel?: string;
  campaigns: { id: number; name: string }[];
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  const bySlug = (slug: string) => navItems.find((i) => i.slug === slug)!;

  const link = ({ slug, label, href, locked }: NavItem) => {
    const active = isActive(pathname, href) && !(slug === "campaigns" && pathname !== href);
    return (
      <Link key={slug} href={href} aria-current={active ? "page" : undefined} onClick={close} className={cn(ROW, active ? ON : OFF)}>
        <span className={cn("size-1.5 shrink-0 rounded-full", active && "bg-foreground")} aria-hidden />
        {label}
        {locked && !unlocked && <Lock className="ml-auto size-3.5 text-muted-foreground" role="img" aria-label="Locked" />}
      </Link>
    );
  };

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="gap-3 px-3 pt-4">
        <Link href="/app" aria-label="Outlead home" onClick={close} className="flex items-center gap-1.5 self-start px-1.5 text-[17px] font-semibold tracking-[-0.03em]">
          Outlead<span className="mt-1.5 size-[5px] bg-[#0a7f53]" aria-hidden />
        </Link>
        {domain && (
          <p className="flex min-w-0 items-center gap-2.5 rounded-lg border bg-card p-2 text-[13.5px] font-medium">
            <span className="grid size-[22px] shrink-0 place-items-center rounded-[5px] bg-foreground text-[11px] text-background uppercase" aria-hidden>
              {domain[0]}
            </span>
            <span className="truncate">{domain}</span>
          </p>
        )}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="App" className="flex flex-col gap-0.5 px-2.5">
          {TOP.map((slug) => link(bySlug(slug)))}
          <p className={HEAD}>Campaigns</p>
          {link({ ...bySlug("campaigns"), label: "Campaigns" })}
          {campaigns.slice(0, 5).map((c) => {
            const href = `/app/campaigns/${c.id}`;
            const active = pathname === href;
            return (
              <Link key={c.id} href={href} aria-current={active ? "page" : undefined} onClick={close} className={cn(ROW, active ? ON : OFF)}>
                <span className="size-1.5 shrink-0 rounded-[2px] bg-input" aria-hidden />
                <span className="truncate">{c.name}</span>
              </Link>
            );
          })}
          <p className={HEAD}>Setup</p>
          {navItems.filter((i) => i.group === "setup").map(link)}
          <p className={HEAD}>More</p>
          {[...navItems.filter((i) => i.group === "main" && ![...TOP, "campaigns"].includes(i.slug)), ...navItems.filter((i) => i.group === "account")].map(link)}
        </nav>
      </SidebarContent>
      <SidebarFooter className="gap-3 p-3">
        <div className="rounded-lg border bg-card p-3">
          <p className="font-mono text-xs tabular-nums">{`Credit: ${creditLabel}`}</p>
          {reservedLabel && (
            <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">{`Reserved: ${reservedLabel}`}</p>
          )}
          <Link href="/app/billing" onClick={close} className="mt-2 inline-block text-xs font-medium hover:underline">
            {TOPUP_ENABLED ? "Top up →" : "View balance →"}
          </Link>
        </div>
        <UserMenu name={name} email={email} />
      </SidebarFooter>
    </Sidebar>
  );
}
