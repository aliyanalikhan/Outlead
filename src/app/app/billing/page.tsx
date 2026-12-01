import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  await requireUser();
  return (
    <>
      <PageTitle>Billing</PageTitle>
      <div className="rounded-[12px] border bg-card p-6">
        <p className="text-sm font-semibold text-[#71717A]">Plan</p>
        <p className="text-base font-semibold">No active subscription</p>
        <p className="mt-2 mb-4 text-sm text-[#52525B]">
          Online checkout is coming soon. Book a demo and we&apos;ll get your account set up.
        </p>
        <Button asChild variant="outline">
          <Link href="/#demo">Book a demo</Link>
        </Button>
      </div>
    </>
  );
}
