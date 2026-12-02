"use client";

import { useActionState } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { sendReplyAction, updateLeadAction } from "@/server/inbox/actions";

export function ReplyForm({ campaignId, personId }: { campaignId: number; personId: string }) {
  const [state, action, pending] = useActionState(sendReplyAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="personId" value={personId} />
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message="Reply sent." />}
      <Field id="body" label="Reply">
        <textarea
          id="body"
          name="body"
          rows={4}
          maxLength={10000}
          required
          placeholder="Write your reply…"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <div className="max-w-[200px]">
        <SubmitButton pending={pending} label="Send reply" busy="Sending…" />
      </div>
    </form>
  );
}

export function LeadStatusForm({
  campaignId,
  personId,
  currentNote,
}: {
  campaignId: number;
  personId: string;
  currentNote: string | null;
}) {
  const [state, action, pending] = useActionState(updateLeadAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="personId" value={personId} />
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message="Saved." />}
      <Field id="status" label="Lead status">
        <Input id="status" name="status" placeholder="interested, qualified, not_interested…" maxLength={40} />
      </Field>
      <Field id="note" label="Private note">
        <textarea
          id="note"
          name="note"
          rows={2}
          defaultValue={currentNote ?? ""}
          maxLength={2000}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <div className="max-w-[200px]">
        <SubmitButton pending={pending} label="Save lead" busy="Saving…" />
      </div>
    </form>
  );
}
