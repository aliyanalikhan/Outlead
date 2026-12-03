"use client";

import { useActionState } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import {
  campaignActionForm,
  type FormState,
  importLeadsAction,
  resumeCampaignAction,
  startSearchAction,
} from "@/server/outreach/actions";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  campaignId: number;
  value?: string;
  label: string;
  busy: string;
};

function CampaignButton({ action, campaignId, value, label, busy }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit} className="flex flex-col items-start gap-2">
      <input type="hidden" name="campaignId" value={campaignId} />
      {value && <input type="hidden" name="action" value={value} />}
      <FormAlert message={state.error ?? ""} />
      <div>
        <SubmitButton pending={pending} label={label} busy={busy} />
      </div>
    </form>
  );
}

export const FindLeadsButton = ({ campaignId }: { campaignId: number }) => (
  <CampaignButton action={startSearchAction} campaignId={campaignId} label="Find leads" busy="Starting…" />
);

export const ResumeButton = ({ campaignId }: { campaignId: number }) => (
  <CampaignButton action={resumeCampaignAction} campaignId={campaignId} label="Resume sending" busy="Resuming…" />
);

export function CampaignLifecycleControls({ campaignId, status }: { campaignId: number; status: string | null }) {
  const props = { action: campaignActionForm, campaignId };
  return (
    <div className="flex flex-wrap items-start gap-2">
      {status === "outreach" && <CampaignButton {...props} value="stop" label="Pause campaign" busy="Pausing…" />}
      {status === "archived" ? (
        <CampaignButton {...props} value="unarchive" label="Unarchive" busy="Restoring…" />
      ) : (
        <CampaignButton {...props} value="archive" label="Archive" busy="Archiving…" />
      )}
    </div>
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
