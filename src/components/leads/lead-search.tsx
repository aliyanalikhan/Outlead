"use client";

import { useActionState } from "react";
import { Field, fieldProps, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lookUpEmail, searchLeads } from "@/server/leads/actions";
import type { Lead } from "@/server/leads/service";

const FIELDS = [
  { id: "jobTitle", label: "Job title", placeholder: "Head of Sales" },
  { id: "company", label: "Companies", placeholder: "Logistics software companies" },
  { id: "country", label: "Country code (optional)", placeholder: "DE, US or GB" },
];

function LeadRow({ lead }: { lead: Lead }) {
  const [state, action, pending] = useActionState(lookUpEmail, {});
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ") || "Unknown";
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold break-words">{name}</p>
        <p className="text-sm break-words text-muted-foreground">
          {[lead.title, lead.company_name].filter(Boolean).join(" — ")}
        </p>
      </div>
      {state.email !== undefined ? (
        <p className="text-sm break-all">{state.email ?? "No email found"}</p>
      ) : (
        <form action={action} className="flex items-center gap-2">
          <input type="hidden" name="first_name" value={lead.first_name ?? ""} />
          <input type="hidden" name="last_name" value={lead.last_name ?? ""} />
          <input type="hidden" name="company_domain" value={lead.company_domain ?? ""} />
          {state.error && <span className="text-sm text-destructive">{state.error}</span>}
          <Button type="submit" variant="outline" disabled={pending}>
            {pending ? "Searching…" : "Find email"}
          </Button>
        </form>
      )}
    </li>
  );
}

export function LeadSearch() {
  const [state, action, pending] = useActionState(searchLeads, {});
  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4 rounded-[12px] border bg-card p-6">
        <FormAlert message={state.error ?? ""} />
        {state.leads?.length === 0 && (
          <FormAlert neutral message="No leads matched. Try a broader description or another country." />
        )}
        {FIELDS.map(({ id, label, placeholder }) => (
          <Field key={id} id={id} label={label}>
            <Input
              {...fieldProps(id)}
              placeholder={placeholder}
              maxLength={200}
              defaultValue={state.values?.[id]}
            />
          </Field>
        ))}
        <p className="text-sm text-muted-foreground">Each search and email lookup uses your credit.</p>
        <SubmitButton pending={pending} label="Search leads" busy="Searching…" />
      </form>
      {Boolean(state.leads?.length) && (
        <ul className="divide-y rounded-[12px] border bg-card px-6">
          {state.leads!.map((lead, i) => (
            <LeadRow key={`${i}-${lead.first_name}-${lead.company_domain}`} lead={lead} />
          ))}
        </ul>
      )}
    </div>
  );
}
