"use client";

import { useActionState, useState } from "react";
import { Field, fieldProps, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { estimateEmails, reviewDeadline } from "@/lib/review";
import { approveCampaignAction } from "@/server/outreach/actions";
import { SampleEmails, type SampleEmail } from "./sample-emails";

const HOLD_DAYS = 3;

export function ReviewPanel({
  campaignId,
  offer,
  leadsFound,
  previews,
  firstSeenAt,
  autoManage,
  perDollar,
  defaultBudget,
}: {
  campaignId: number;
  offer: string | null;
  leadsFound: number;
  previews: SampleEmail[];
  firstSeenAt: Date | null;
  autoManage: boolean;
  perDollar: number;
  defaultBudget: number;
}) {
  const [state, action, pending] = useActionState(approveCampaignAction, {});
  const [dollars, setDollars] = useState(defaultBudget > 0 ? defaultBudget : 10);
  const approxEmails = estimateEmails(dollars, perDollar);
  const reserve = dollars * HOLD_DAYS;

  return (
    <section className="flex flex-col gap-4 rounded-[12px] border bg-card p-6">
      <h2 className="text-base font-semibold">Review before sending</h2>
      {offer && (
        <p className="text-sm text-muted-foreground">
          <strong>Targeting:</strong> {offer}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        <strong>Leads found:</strong> {leadsFound}
      </p>
      <p className="text-sm text-muted-foreground">{reviewDeadline(firstSeenAt, autoManage)}</p>

      <div>
        <h3 className="mb-2 text-sm font-medium">Sample emails</h3>
        <SampleEmails emails={previews} />
      </div>

      <form action={action} className="flex max-w-[360px] flex-col gap-3 border-t pt-4">
        <input type="hidden" name="campaignId" value={campaignId} />
        <FormAlert message={state.error ?? ""} />
        <Field id="approve-budget" label="Daily budget (USD)">
          <Input
            {...fieldProps("budget")}
            id="approve-budget"
            type="number"
            min={2}
            step={1}
            value={dollars}
            onChange={(e) => setDollars(Number(e.target.value) || 0)}
            required
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          About {approxEmails} emails a day (depends on available leads and your sending schedule). Reserves $
          {reserve} from your credit.
        </p>
        <SubmitButton pending={pending} label="Approve and start sending" busy="Approving…" />
      </form>
    </section>
  );
}
