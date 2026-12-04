"use client";

import { initializePaddle, type Environments, type Paddle } from "@paddle/paddle-js";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FormAlert } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";
import { PACKS, TOPUP_ENABLED } from "@/content/pricing";
import { cn } from "@/lib/utils";

const label = (usd: number) => `$${usd.toLocaleString("en-US")}`;
const LOAD_ERROR = "We couldn't load checkout. Please refresh the page and try again.";

/** Amount slider and checkout button. Amounts are the credit bought; tax is added by Paddle. */
export function TopUp({
  environment,
  token,
  email,
  accountId,
}: {
  environment: Environments;
  token: string;
  email?: string;
  accountId?: string; // absent when signed out
}) {
  const [paddle, setPaddle] = useState<Paddle>();
  const [index, setIndex] = useState(1);
  const [error, setError] = useState("");
  const selected = PACKS[index];

  useEffect(() => {
    initializePaddle({ environment, token })
      .then((instance) => (instance ? setPaddle(instance) : setError(LOAD_ERROR)))
      .catch(() => setError(LOAD_ERROR));
  }, [environment, token]);

  function buy() {
    paddle?.Checkout.open({
      items: [{ priceId: selected.priceId, quantity: 1 }],
      // Tells the webhook whose wallet to credit.
      customData: { accountId },
      ...(email && { customer: { email } }),
      settings: {
        displayMode: "overlay",
        variant: "one-page",
        successUrl: `${window.location.origin}/welcome`,
      },
    });
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <FormAlert message={error} />
      <div>
        <input
          type="range"
          min={0}
          max={PACKS.length - 1}
          step={1}
          value={index}
          onChange={(event) => setIndex(Number(event.target.value))}
          aria-label="Top-up amount"
          aria-valuetext={label(selected.usd)}
          className="w-full cursor-pointer accent-primary"
        />
        <div className="flex justify-between text-sm">
          {PACKS.map((pack, i) => (
            <button
              key={pack.priceId}
              type="button"
              onClick={() => setIndex(i)}
              className={cn("py-1", i === index ? "font-semibold" : "text-muted-foreground")}
            >
              {label(pack.usd)}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Plus applicable taxes</p>
      <div className="flex justify-end">
        {accountId && !TOPUP_ENABLED ? (
          <p className="text-sm text-muted-foreground">Online top-up isn&apos;t available yet.</p>
        ) : accountId ? (
          <Button disabled={!paddle} onClick={buy}>
            Top up {label(selected.usd)}
          </Button>
        ) : (
          <Button asChild>
            <Link href="/signup">Create an account to top up</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
