"use client";

import { useActionState } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import {
  addMailboxAction,
  createInternalCampaignAction,
  discoverLeadsAction,
  importInternalCsvAction,
  importInternalDatasetAction,
  setMailboxCapAction,
  testMailboxAction,
} from "@/server/internal/actions";

export function AddMailboxForm() {
  const [state, action, pending] = useActionState(addMailboxAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <Field id="mb-email" label="Account login email">
        <Input id="mb-email" name="email" type="email" required placeholder="sender@yourdomain.com" />
      </Field>
      <Field id="mb-name" label="Sender display name">
        <Input id="mb-name" name="displayName" placeholder="Daniel Carter" maxLength={120} />
      </Field>
      <Field id="mb-from" label="Send-from alias (optional)">
        <Input id="mb-from" name="fromEmail" type="email" placeholder="daniel@yourdomain.com" />
      </Field>
      <Field id="mb-pass" label="Password / App password">
        <Input id="mb-pass" name="appPassword" type="password" required placeholder="App password or mail password" />
      </Field>
      <Field id="mb-cap" label="Max daily cap (after warmup)">
        <Input id="mb-cap" name="dailyCap" type="number" min={1} max={100} defaultValue={25} required />
      </Field>
      <details className="rounded-md border px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-muted-foreground">
          Custom mail server (optional)
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Field id="mb-smtp-host" label="Outgoing host">
            <Input id="mb-smtp-host" name="smtpHost" placeholder="Default outgoing server" />
          </Field>
          <Field id="mb-smtp-port" label="Outgoing port">
            <Input id="mb-smtp-port" name="smtpPort" type="number" placeholder="587" />
          </Field>
          <Field id="mb-imap-host" label="Incoming host">
            <Input id="mb-imap-host" name="imapHost" placeholder="Default incoming server" />
          </Field>
          <Field id="mb-imap-port" label="Incoming port">
            <Input id="mb-imap-port" name="imapPort" type="number" placeholder="993" />
          </Field>
        </div>
      </details>
      <div className="max-w-[220px]">
        <SubmitButton pending={pending} label="Add sending account" busy="Saving…" />
      </div>
    </form>
  );
}

export function MailboxCapForm({ mailboxId, dailyCap }: { mailboxId: string; dailyCap: number }) {
  const [state, action, pending] = useActionState(setMailboxCapAction, {});
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="mailboxId" value={mailboxId} />
      <label htmlFor={`cap-${mailboxId}`} className="text-xs text-muted-foreground">
        Max/day
      </label>
      <Input
        id={`cap-${mailboxId}`}
        name="dailyCap"
        type="number"
        min={1}
        max={100}
        defaultValue={dailyCap}
        required
        className="h-8 w-20"
      />
      <SubmitButton pending={pending} label="Save" busy="Saving…" />
      {state.error && <span className="text-xs text-destructive">{state.error}</span>}
      {state.ok && <span className="text-xs text-emerald-700">{state.ok}</span>}
    </form>
  );
}

export function TestMailboxButton({ mailboxId }: { mailboxId: string }) {
  const [state, action, pending] = useActionState(testMailboxAction, {});
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="mailboxId" value={mailboxId} />
      <SubmitButton pending={pending} label="Verify connection" busy="Checking…" />
      {state.error && <span className="text-xs text-destructive">{state.error}</span>}
      {state.ok && <span className="text-xs text-emerald-700">{state.ok}</span>}
    </form>
  );
}

export function CreateInternalCampaignForm() {
  const [state, action, pending] = useActionState(createInternalCampaignAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <Field id="ic-name" label="Campaign name">
        <Input id="ic-name" name="name" required placeholder="Creator Brands Q1" />
      </Field>
      <Field id="ic-offer" label="Offer (short)">
        <Input id="ic-offer" name="offer" placeholder="Video production & creator growth" />
      </Field>
      <Field id="ic-instructions" label="AI personalization instructions">
        <textarea
          id="ic-instructions"
          name="instructions"
          rows={2}
          placeholder="Keep it under 80 words, casual, ask one low-friction question."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <div className="max-w-[220px]">
        <SubmitButton pending={pending} label="Create campaign" busy="Creating…" />
      </div>
    </form>
  );
}

export function InternalLeadForms({ campaignId }: { campaignId: string }) {
  const [csvState, csvAction, csvPending] = useActionState(importInternalCsvAction, {});
  const [discState, discAction, discPending] = useActionState(discoverLeadsAction, {});
  const [dsState, dsAction, dsPending] = useActionState(importInternalDatasetAction, {});

  return (
    <div className="mt-3 grid gap-4 border-t pt-3 lg:grid-cols-3">
      <form action={csvAction} className="flex flex-col gap-2">
        <input type="hidden" name="campaignId" value={campaignId} />
        <label className="text-xs font-medium">Upload CSV (up to 10,000 leads)</label>
        <input
          type="file"
          name="csvFile"
          accept=".csv,text/csv"
          className="text-xs file:mr-2 file:rounded file:border file:bg-background file:px-2 file:py-1 file:text-xs"
        />
        <textarea
          name="csv"
          rows={2}
          placeholder="Or paste: email,first_name,last_name,company"
          className="w-full rounded-md border bg-background px-2 py-1.5 font-mono text-xs"
        />
        {csvState.error && <span className="text-xs text-destructive">{csvState.error}</span>}
        {csvState.ok && <span className="text-xs text-emerald-700">{csvState.ok}</span>}
        <SubmitButton pending={csvPending} label="Import & verify emails" busy="Verifying…" />
      </form>

      <form action={discAction} className="flex flex-col gap-2">
        <input type="hidden" name="campaignId" value={campaignId} />
        <input type="hidden" name="provider" value="all" />
        <label className="text-xs font-medium">Automatic bulk lead search</label>
        <p className="text-[11px] text-muted-foreground">
          Searches all connected lead sources in parallel using AI-expanded queries, verifies every email, and saves
          ready leads here.
        </p>
        <Input name="query" placeholder="video creator brand USA" />
        {discState.error && <span className="text-xs text-destructive">{discState.error}</span>}
        {discState.ok && <span className="text-xs text-emerald-700">{discState.ok}</span>}
        <SubmitButton pending={discPending} label="Find verified leads" busy="Finding & verifying…" />
      </form>

      <form action={dsAction} className="flex flex-col gap-2">
        <input type="hidden" name="campaignId" value={campaignId} />
        <label className="text-xs font-medium">Bulk dataset sync (up to 10,000)</label>
        <Input name="datasetId" placeholder="External dataset ID" />
        <Input name="limit" type="number" min={1} max={10000} defaultValue={5000} />
        {dsState.error && <span className="text-xs text-destructive">{dsState.error}</span>}
        {dsState.ok && <span className="text-xs text-emerald-700">{dsState.ok}</span>}
        <SubmitButton pending={dsPending} label="Sync & verify dataset" busy="Syncing…" />
      </form>
    </div>
  );
}
