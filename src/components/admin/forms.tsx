"use client";

import { useEffect, useRef } from "react";
import { FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { useSave } from "@/components/setup/fields";
import { Input } from "@/components/ui/input";
import { adjustCreditAction, updateMarkupAction } from "@/server/admin/actions";

export function CreditForm({ accountId, email }: { accountId: string; email: string }) {
  const { state, pending, form } = useSave(adjustCreditAction);
  const ref = useRef<HTMLFormElement>(null);
  // Cleared after success, so a second click cannot add the same credit again.
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form {...form} ref={ref} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="accountId" value={accountId} />
      <Input
        name="dollars"
        type="number"
        step="0.01"
        min={-10000}
        max={10000}
        required
        placeholder="USD (-5 removes)"
        aria-label={`Credit in dollars for ${email}`}
        className="w-40"
      />
      <Input name="reason" required maxLength={200} placeholder="Reason" aria-label={`Reason for ${email}`} className="w-60" />
      <div>
        <SubmitButton pending={pending} label="Apply credit" busy="Saving…" />
      </div>
      <FormAlert message={state.error ?? ""} />
      {state.ok && !pending && <FormAlert neutral message="Saved." />}
    </form>
  );
}

export function MarkupForm({ action, percent }: { action: string; percent: number }) {
  const { state, pending, form } = useSave(updateMarkupAction);
  const label = action.replaceAll("_", " ");
  return (
    <form {...form} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="action" value={action} />
      <Input
        name="percent"
        type="number"
        step="0.01"
        min={0}
        max={1000}
        required
        defaultValue={percent}
        aria-label={`Markup percent for ${label}`}
        className="w-28"
      />
      <span aria-hidden>%</span>
      <div>
        <SubmitButton pending={pending} label="Save" busy="Saving…" />
      </div>
      <FormAlert message={state.error ?? ""} />
      {state.ok && !pending && <FormAlert neutral message="Saved." />}
    </form>
  );
}
