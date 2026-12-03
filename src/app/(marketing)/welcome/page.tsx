import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Welcome" };

// Anyone can open this URL, so it confirms nothing. Only a verified Paddle webhook may grant access.
export default function WelcomePage() {
  return (
    <div className="mx-auto my-16 flex w-[calc(100%-2rem)] max-w-[440px] flex-col items-center gap-4 rounded-[12px] border bg-card p-8 text-center md:my-24">
      <h1 className="text-2xl leading-[30px] font-semibold">Thanks for your order</h1>
      <p className="text-base text-muted-foreground">
        Paddle will email your receipt. Your credits appear on the Billing page once the payment is
        confirmed.
      </p>
      <Button asChild>
        <Link href="/app/billing">Open Billing</Link>
      </Button>
    </div>
  );
}
