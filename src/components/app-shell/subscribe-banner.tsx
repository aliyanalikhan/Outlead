import { Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Phase 3 wires checkout to this button; until then it opens Billing. */
export function SubscribeBanner() {
  return (
    <aside className="mb-8 flex flex-col gap-4 rounded-[12px] border border-[#A7F3D0] bg-[#ECFDF5] px-6 py-4 sm:flex-row sm:items-center">
      <Lock className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="flex-1">
        <p className="text-base font-semibold">Subscribe to unlock Outlead</p>
        <p className="text-sm text-[#52525B]">
          Your account is ready. Start a subscription to search leads, run AI campaigns and manage replies.
        </p>
      </div>
      <Button asChild className="w-full sm:w-auto">
        <Link href="/app/billing">Subscribe to unlock</Link>
      </Button>
    </aside>
  );
}
