"use client";

import { PanelLeft } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { useSidebar } from "@/components/ui/sidebar";
import { TOPUP_ENABLED } from "@/content/pricing";

export function MobileTopBar({ creditLabel, reservedLabel }: { creditLabel?: string; reservedLabel?: string }) {
  const { toggleSidebar } = useSidebar();
  return (
    <header className="flex h-14 items-center gap-2 border-b bg-card px-2 md:hidden">
      <button
        type="button"
        aria-label="Open navigation"
        onClick={toggleSidebar}
        className="flex size-11 items-center justify-center rounded-lg hover:bg-muted"
      >
        <PanelLeft className="size-4" aria-hidden />
      </button>
      <Logo href="/app" />
      {creditLabel && (
        <div className="ml-auto flex items-center gap-2 pr-2">
          <div className="text-right font-mono tabular-nums">
            <p className="text-sm">{`Credit: ${creditLabel}`}</p>
            {reservedLabel && <p className="text-xs text-muted-foreground">{`Reserved: ${reservedLabel}`}</p>}
          </div>
          <Link href="/app/billing" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
            {TOPUP_ENABLED ? "Top up" : "Balance"}
          </Link>
        </div>
      )}
    </header>
  );
}
