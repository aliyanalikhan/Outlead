"use client";

import { useState } from "react";
import { Field } from "@/components/auth/auth-ui";
import { NativeSelect, SaveRow, useSave } from "@/components/setup/fields";
import { Textarea } from "@/components/ui/textarea";
import { LEAD_STATUSES, NOTE_LIMIT } from "@/lib/setup-options";
import { sendReplyAction, updateLeadAction } from "@/server/inbox/actions";

type Target = { campaignId: number; personId: string };

const Hidden = ({ campaignId, personId }: Target) => (
  <>
    <input type="hidden" name="campaignId" value={campaignId} />
    <input type="hidden" name="personId" value={personId} />
  </>
);

export function ReplyForm(target: Target) {
  const [body, setBody] = useState("");
  const { state, pending, form } = useSave(async (prev, data) => {
    const result = await sendReplyAction(prev, data);
    if (result.ok) setBody("");
    return result;
  });
  return (
    <form {...form} className="flex flex-col gap-3">
      <Hidden {...target} />
      <Field id="body" label="Reply">
        <Textarea
          id="body"
          name="body"
          rows={4}
          maxLength={10000}
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write your reply…"
        />
      </Field>
      <SaveRow pending={pending} state={state} label="Send reply" />
    </form>
  );
}

export function LeadStatusForm({ currentNote, ...target }: Target & { currentNote: string | null }) {
  const { state, pending, form } = useSave(updateLeadAction);
  return (
    <form {...form} className="flex flex-col gap-3">
      <Hidden {...target} />
      <Field id="status" label="Lead status">
        <NativeSelect id="status" name="status" defaultValue="">
          <option value="">Leave unchanged</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field id="note" label="Private note">
        <Textarea id="note" name="note" rows={3} defaultValue={currentNote ?? ""} maxLength={NOTE_LIMIT} />
      </Field>
      <SaveRow pending={pending} state={state} label="Save lead" />
    </form>
  );
}
