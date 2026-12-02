"use client";

import { useActionState } from "react";
import { Field, fieldProps, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { addSuppressionAction } from "@/server/suppression/actions";

export function SuppressionForm() {
  const [state, action, pending] = useActionState(addSuppressionAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message="Added to do-not-contact list." />}
      <Field id="kind" label="List type">
        <select id="kind" name="kind" className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="people">People (emails)</option>
          <option value="companies">Companies (domains)</option>
        </select>
      </Field>
      <Field id="name" label="List name">
        <Input {...fieldProps("name")} placeholder="do-not-contact" maxLength={200} required />
      </Field>
      <Field id="entries" label="One email or domain per line">
        <textarea
          id="entries"
          name="entries"
          rows={4}
          required
          placeholder="competitor.com"
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        />
      </Field>
      <div className="max-w-[200px]">
        <SubmitButton pending={pending} label="Add to list" busy="Saving…" />
      </div>
    </form>
  );
}
