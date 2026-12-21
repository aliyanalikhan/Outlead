"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Field, FormAlert } from "@/components/auth/auth-ui";
import { NativeSelect, SaveRow, useSave } from "@/components/setup/fields";
import { Textarea } from "@/components/ui/textarea";
import { LEAD_STATUSES, NOTE_LIMIT } from "@/lib/setup-options";
import { updateLeadAction } from "@/server/inbox/actions";
import type { FormState } from "@/server/outreach/run";

type Target = { campaignId: number; personId: string };

const Hidden = ({ campaignId, personId }: Target) => (
  <>
    <input type="hidden" name="campaignId" value={campaignId} />
    <input type="hidden" name="personId" value={personId} />
  </>
);

/** The reply box. The draft is cleared only when the send succeeds. */
export function ReplyForm({
  action,
  fields,
  from,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string | number>;
  from?: string;
}) {
  const [body, setBody] = useState("");
  const { state, pending, form } = useSave(async (prev, data) => {
    const result = await action(prev, data);
    if (result.ok) setBody("");
    return result;
  });
  return (
    <form {...form} className="flex flex-col gap-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="rounded-[10px] border border-foreground bg-card focus-within:ring-3 focus-within:ring-ring/50">
        <label htmlFor="body" className="sr-only">
          Reply
        </label>
        <textarea
          id="body"
          name="body"
          maxLength={10000}
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            if (!pending && !e.repeat) e.currentTarget.form?.requestSubmit();
          }}
          placeholder="Write your reply…"
          className="block field-sizing-content min-h-18 w-full resize-none bg-transparent px-3.5 py-3 text-base break-words outline-none placeholder:text-muted-foreground focus-visible:outline-none! md:text-[13.5px]"
        />
        {state.error && (
          <div className="px-2.5 pb-2">
            <FormAlert message={state.error} />
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-[#eeeeec] px-2.5 py-2">
          {from && <span className="min-w-0 text-[12.5px] break-all text-muted-foreground">From {from}</span>}
          <button
            type="submit"
            disabled={pending}
            aria-label={pending ? undefined : "Send reply"}
            className="ml-auto flex shrink-0 items-center gap-1 rounded-md bg-foreground px-3.5 py-1.5 font-medium text-background outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
          >
            {pending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Sending…
              </>
            ) : (
              <>
                Send
                <span aria-hidden className="font-mono text-[11px] opacity-60">
                  ⌘↵
                </span>
              </>
            )}
          </button>
        </div>
      </div>
      {state.ok && !pending && <FormAlert neutral message="Sent." />}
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
