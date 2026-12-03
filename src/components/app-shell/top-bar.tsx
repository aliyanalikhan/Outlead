"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItems } from "./nav-items";

export function TopBar({ domain, campaigns }: { domain: string | null; campaigns: { id: number; name: string }[] }) {
  const pathname = usePathname();
  const campaign = campaigns.find((c) => pathname === `/app/campaigns/${c.id}`);
  // The longest matching address names the page; /app only matches itself.
  const item = navItems
    .filter((i) => pathname === i.href || (i.href !== "/app" && pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const crumb = campaign ? `Campaigns / ${campaign.name}` : (item?.label ?? "App");
  return (
    <header className="hidden h-[52px] shrink-0 items-center justify-between gap-4 border-b bg-background px-7 text-[13.5px] md:flex">
      <p className="flex min-w-0 gap-2 text-muted-foreground">
        <span>{domain ?? "Outlead"}</span>
        <span aria-hidden>/</span>
        <span className="truncate font-medium text-foreground">{crumb}</span>
      </p>
      <Link href="mailto:business@designkhan.com" className="rounded-[7px] border bg-card px-3 py-1.5 hover:border-foreground">
        Help
      </Link>
    </header>
  );
}
