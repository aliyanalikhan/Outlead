"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, fieldProps, FormAlert, LINK, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { estimateSentence } from "@/lib/review";
import { approveCampaignAction } from "@/server/outreach/actions";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function ReviewPanel({
  campaignId,
  defaultBudget,
  availableDollars,
  reservedDollars,
  holdDays,
  emailsPerDollar,
  deadline,
  gated,
}: {
  campaignId: number;
  defaultBudget: number | null;
  availableDollars: number;
  /** Credit already reserved for this project's budget. */
  reservedDollars: number;
  holdDays: number;
  emailsPerDollar: number;
  deadline: string;
  gated: boolean;
}) {
  const [state, action, pending] = useActionState(approveCampaignAction, {});
  const [budget, setBudget] = useState(defaultBudget ? String(defaultBudget) : "");
  const dollars = Number(budget) || 0;
  const reserve = dollars * holdDays;
  // A convenience only: the server decides what the reservation is.
  const short = reserve > availableDollars + reservedDollars;

  return (
    <section aria-labelledby="approve-title" className="flex flex-col gap-4 rounded-[12px] border bg-card p-6">
      <h2 id="approve-title" className="text-base font-semibold">
        Approve and start sending
      </h2>
      <p className="text-sm text-muted-foreground">{deadline}</p>
      {gated && <p className="text-sm text-muted-foreground">Sending starts only when you approve.</p>}
      <form action={action} className="flex max-w-[420px] flex-col gap-3">
        <input type="hidden" name="campaignId" value={campaignId} />
        <FormAlert message={state.error ?? ""} />
        <Field id="budget" label="Daily budget (USD)">
          <Input
            {...fieldProps("budget")}
            type="number"
            inputMode="numeric"
            min={2}
            step={1}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            required
          />
        </Field>
        <p className="text-sm text-muted-foreground">
          This budget is shared by all your campaigns. {estimateSentence(dollars, emailsPerDollar)}
        </p>
        <p className="text-sm text-muted-foreground">
          We reserve about {usd.format(reserve)} ({holdDays} days of budget). You have{" "}
          {usd.format(availableDollars)} available
          {reservedDollars > 0 ? ` and ${usd.format(reservedDollars)} already reserved` : ""}.
        </p>
        {short && (
          <p className="text-sm text-destructive">
            Not enough credit for this budget.{" "}
            <Link href="/app/billing" className={LINK}>
              Top up
            </Link>
          </p>
        )}
        <fieldset disabled={short}>
          <SubmitButton pending={pending} label="Approve and start sending" busy="Approving…" />
        </fieldset>
      </form>
    </section>
  );
}
