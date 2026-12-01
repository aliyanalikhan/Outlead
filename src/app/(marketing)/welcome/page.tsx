import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Welcome" };

// Anyone can open this URL, so it confirms nothing. Only a verified Paddle webhook may grant access.
export default function WelcomePage() {
  return (
    <div className="mx-auto flex max-w-[400px] flex-col items-center gap-4 px-4 py-24 text-center">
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
