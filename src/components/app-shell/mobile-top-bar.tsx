"use client";

import { PanelLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { useSidebar } from "@/components/ui/sidebar";

export function MobileTopBar() {
  const { toggleSidebar } = useSidebar();
  return (
    <header className="flex h-14 items-center gap-2 border-b bg-background px-2 md:hidden">
      <button
        type="button"
        aria-label="Open navigation"
        onClick={toggleSidebar}
        className="flex size-11 items-center justify-center rounded-lg hover:bg-zinc-100"
      >
        <PanelLeft className="size-4" aria-hidden />
      </button>
      <Logo href="/app" />
    </header>
  );
}
