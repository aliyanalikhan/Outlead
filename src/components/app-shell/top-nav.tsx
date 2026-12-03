"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-items";
import { UserMenu } from "./user-menu";

const TABS = ["overview", "campaigns", "inbox", "setup"].map((slug) => navItems.find((i) => i.slug === slug)!);

// /app is the parent of every section, so only an exact match counts for it.
const isActive = (pathname: string, href: string) =>
  pathname === href || (href !== "/app" && pathname.startsWith(`${href}/`));

export function TopNav({
  name,
  email,
  domain,
  creditLabel,
}: {
  name: string;
  email: string;
  domain: string | null;
  creditLabel: string;
}) {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-4 px-4 md:grid md:h-[58px] md:grid-cols-[1fr_auto_1fr] md:px-6">
        <div className="flex h-14 min-w-0 flex-1 items-center gap-3.5">
          <Link href="/app" aria-label="Outlead home" className="flex items-center gap-1.5 text-[17px] font-semibold tracking-[-0.03em]">
            Outlead<span className="mt-1.5 size-[5px] bg-[#0a7f53]" aria-hidden />
          </Link>
          {domain && (
            <span className="hidden min-w-0 items-center gap-2 text-sm font-medium sm:flex">
              <span className="text-input" aria-hidden>/</span>
              <span className="grid size-[18px] shrink-0 place-items-center rounded bg-foreground text-[10px] text-background uppercase" aria-hidden>
                {domain[0]}
              </span>
              <span className="truncate">{domain}</span>
            </span>
          )}
        </div>
        <nav aria-label="App" className="order-last mb-2 flex w-full rounded-[9px] bg-secondary p-[3px] md:order-none md:mb-0 md:w-auto">
          {TABS.map((tab) => {
            const active = isActive(pathname, tab.href);
            return (
              <Link
                key={tab.slug}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex-1 rounded-[7px] px-4 py-1.5 text-center text-sm font-medium",
                  active ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex h-14 items-center justify-end gap-2">
          <p className="font-mono text-xs whitespace-nowrap tabular-nums">{`Credit: ${creditLabel}`}</p>
          <Link href="/app/billing" className="rounded-full border bg-card px-3 py-1.5 text-xs font-medium whitespace-nowrap hover:border-foreground">
            Top up
          </Link>
          <UserMenu name={name} email={email} />
        </div>
      </div>
    </header>
  );
}
