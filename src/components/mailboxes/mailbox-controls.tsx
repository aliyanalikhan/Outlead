"use client";

import { useActionState } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import {
  addMailboxAction,
  createInternalCampaignAction,
  discoverLeadsAction,
  importInternalCsvAction,
  testMailboxAction,
} from "@/server/internal/actions";

export function AddMailboxForm() {
  const [state, action, pending] = useActionState(addMailboxAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <Field id="mb-email" label="Email address (Gmail or custom domain)">
        <Input id="mb-email" name="email" type="email" required placeholder="aliyan@getoutlead.online" />
      </Field>
      <Field id="mb-name" label="Sender display name">
        <Input id="mb-name" name="displayName" placeholder="Aliyan Khan" maxLength={120} />
      </Field>
      <Field id="mb-from" label="Send-from alias (optional, e.g. Cloudflare-routed domain)">
        <Input id="mb-from" name="fromEmail" type="email" placeholder="aliyan@getoutlead.online" />
      </Field>
      <Field id="mb-pass" label="Password / App Password">
        <Input id="mb-pass" name="appPassword" type="password" required placeholder="App password or SMTP password" />
      </Field>
      <Field id="mb-cap" label="Max daily cap (after 2-week warmup)">
        <Input id="mb-cap" name="dailyCap" type="number" min={1} max={100} defaultValue={25} required />
      </Field>
      <details className="rounded-md border px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-muted-foreground">
          Custom SMTP/IMAP server (leave blank for Gmail)
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Field id="mb-smtp-host" label="SMTP host">
            <Input id="mb-smtp-host" name="smtpHost" placeholder="smtp.gmail.com" />
          </Field>
          <Field id="mb-smtp-port" label="SMTP port">
            <Input id="mb-smtp-port" name="smtpPort" type="number" placeholder="587" />
          </Field>
          <Field id="mb-imap-host" label="IMAP host">
            <Input id="mb-imap-host" name="imapHost" placeholder="imap.gmail.com" />
          </Field>
          <Field id="mb-imap-port" label="IMAP port">
            <Input id="mb-imap-port" name="imapPort" type="number" placeholder="993" />
          </Field>
        </div>
      </details>
      <div className="max-w-[220px]">
        <SubmitButton pending={pending} label="Add mailbox" busy="Saving…" />
      </div>
    </form>
  );
}

export function TestMailboxButton({ mailboxId }: { mailboxId: string }) {
  const [state, action, pending] = useActionState(testMailboxAction, {});
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="mailboxId" value={mailboxId} />
      <SubmitButton pending={pending} label="Test SMTP/IMAP" busy="Testing…" />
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
        <Input id="ic-name" name="name" required placeholder="Talent Agencies Q1" />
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

  return (
    <div className="mt-3 grid gap-4 border-t pt-3 md:grid-cols-2">
      <form action={csvAction} className="flex flex-col gap-2">
        <input type="hidden" name="campaignId" value={campaignId} />
        <label className="text-xs font-medium">Import CSV (email,first_name,last_name,company)</label>
        <textarea
          name="csv"
          rows={3}
          placeholder="alex@agency.com,Alex,Smith,Peak Agency"
          className="w-full rounded-md border bg-background px-2 py-1.5 font-mono text-xs"
        />
        {csvState.error && <span className="text-xs text-destructive">{csvState.error}</span>}
        {csvState.ok && <span className="text-xs text-emerald-700">{csvState.ok}</span>}
        <SubmitButton pending={csvPending} label="Import & verify MX" busy="Importing…" />
      </form>

      <form action={discAction} className="flex flex-col gap-2">
        <input type="hidden" name="campaignId" value={campaignId} />
        <label className="text-xs font-medium">Free lead discovery (Tavily / Serper + site scraper)</label>
        <select name="provider" className="h-9 rounded-md border bg-background px-2 text-xs">
          <option value="tavily">Tavily (1,000 free/mo)</option>
          <option value="serper">Serper (2,500 free)</option>
        </select>
        <Input name="query" placeholder="talent management agency creators USA" />
        {discState.error && <span className="text-xs text-destructive">{discState.error}</span>}
        {discState.ok && <span className="text-xs text-emerald-700">{discState.ok}</span>}
        <SubmitButton pending={discPending} label="Discover leads" busy="Searching…" />
      </form>
    </div>
  );
}
