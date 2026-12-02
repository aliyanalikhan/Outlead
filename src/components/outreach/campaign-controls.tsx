"use client";

import { useActionState } from "react";
import { Field, fieldProps, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  campaignActionForm,
  importLeadsAction,
  updateCampaignAction,
} from "@/server/outreach/actions";

export function CampaignLifecycleControls({ campaignId, status }: { campaignId: number; status: string | null }) {
  const [state, action, pending] = useActionState(campaignActionForm, {});
  return (
    <div className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      <div className="flex flex-wrap gap-2">
        {status !== "outreach" && status !== "archived" && (
          <form action={action}>
            <input type="hidden" name="campaignId" value={campaignId} />
            <input type="hidden" name="action" value="start" />
            <SubmitButton pending={pending} label="Start campaign" busy="Starting…" />
          </form>
        )}
        {status === "outreach" && (
          <form action={action}>
            <input type="hidden" name="campaignId" value={campaignId} />
            <input type="hidden" name="action" value="stop" />
            <SubmitButton pending={pending} label="Pause campaign" busy="Pausing…" />
          </form>
        )}
        {status !== "archived" ? (
          <form action={action}>
            <input type="hidden" name="campaignId" value={campaignId} />
            <input type="hidden" name="action" value="archive" />
            <SubmitButton pending={pending} label="Archive" busy="Archiving…" />
          </form>
        ) : (
          <form action={action}>
            <input type="hidden" name="campaignId" value={campaignId} />
            <input type="hidden" name="action" value="unarchive" />
            <SubmitButton pending={pending} label="Unarchive" busy="Restoring…" />
          </form>
        )}
      </div>
    </div>
  );
}

export function CampaignSettingsForm({ campaignId }: { campaignId: number }) {
  const [state, action, pending] = useActionState(updateCampaignAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      <FormAlert message={state.error ?? ""} />
      <Field id="senderName" label="Sender name">
        <Input {...fieldProps("senderName")} placeholder="Alex from Acme" maxLength={120} />
      </Field>
      <Field id="targeting" label="Targeting (re-targeting drops uncontacted leads)">
        <Input {...fieldProps("targeting")} placeholder="VP of Sales at B2B SaaS in US" maxLength={500} />
      </Field>
      <Field id="emailBrief" label="Email brief">
        <textarea
          id="emailBrief"
          name="emailBrief"
          rows={3}
          maxLength={2000}
          placeholder="Short, plain-text outreach angle…"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <div className="flex items-center gap-2">
        <Checkbox id="autoReplyEnabled" name="autoReplyEnabled" />
        <label htmlFor="autoReplyEnabled" className="text-sm font-medium">
          Enable AI auto-reply
        </label>
      </div>
      <div className="max-w-[240px]">
        <SubmitButton pending={pending} label="Save settings" busy="Saving…" />
      </div>
    </form>
  );
}

export function ImportLeadsForm({ campaignId }: { campaignId: number }) {
  const [state, action, pending] = useActionState(importLeadsAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="campaignId" value={campaignId} />
      <FormAlert message={state.error ?? ""} />
      {state.imported !== undefined && (
        <FormAlert neutral message={`Imported ${state.imported} leads, skipped ${state.skipped ?? 0}.`} />
      )}
      <Field id="csv" label="Import leads (CSV: email,first_name,last_name,company_name)">
        <textarea
          id="csv"
          name="csv"
          rows={4}
          placeholder="pat@acme.com,Pat,Lee,Acme"
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        />
      </Field>
      <div className="max-w-[240px]">
        <SubmitButton pending={pending} label="Import CSV" busy="Importing…" />
      </div>
    </form>
  );
}
