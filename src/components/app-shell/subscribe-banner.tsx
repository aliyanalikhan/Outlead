import { Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TOPUP_ENABLED } from "@/content/pricing";

export function SubscribeBanner() {
  return (
    <aside className="mb-8 flex flex-col gap-4 rounded-[12px] border border-primary/40 bg-sidebar-accent px-6 py-4 sm:flex-row sm:items-center">
      <Lock className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="flex-1">
        <p className="text-base font-semibold">Add credits to unlock Outlead</p>
        <p className="text-sm text-muted-foreground">
          Your account is ready. {TOPUP_ENABLED ? "Buy" : "Get"} usage credits to search leads and send AI email
          campaigns.
        </p>
      </div>
      <Button asChild className="w-full sm:w-auto">
        <Link href="/app/billing">{TOPUP_ENABLED ? "Buy credits" : "View balance"}</Link>
      </Button>
    </aside>
  );
}
