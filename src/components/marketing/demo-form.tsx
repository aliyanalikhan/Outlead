"use client";

import { CircleCheck } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Field, fieldProps, focusFirstError, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitDemoRequest } from "@/server/demo-action";

const INPUTS = [
  { id: "name", label: "Name", placeholder: "Jane Smith", autoComplete: "name", type: "text" },
  { id: "email", label: "Work email", placeholder: "jane@company.com", autoComplete: "email", type: "email" },
  { id: "company", label: "Company", placeholder: "Company name", autoComplete: "organization", type: "text" },
  { id: "website", label: "Website", placeholder: "company.com", autoComplete: "url", type: "text" },
] as const;

const CARD = "w-full max-w-[480px] rounded-[12px] border bg-card p-6 md:p-8";

export function DemoForm() {
  const [state, action, pending] = useActionState(submitDemoRequest, { ok: false });
  const [length, setLength] = useState(0);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.fieldErrors) focusFirstError(state.fieldErrors);
  }, [state]);

  if (state.ok) {
    return (
      <div role="status" className={`${CARD} flex flex-col items-center gap-2 text-center`}>
        <CircleCheck className="size-6 text-primary" aria-hidden />
        <h3 className="text-base font-semibold">Thanks, we got your request</h3>
        <p className="text-base break-words text-muted-foreground [overflow-wrap:anywhere]">
          We&apos;ll reply to {state.email} to find a time that works.
        </p>
      </div>
    );
  }

  return (
    <form action={action} noValidate className={`${CARD} flex flex-col gap-6`}>
      <FormAlert message={state.formError ?? ""} />
      <fieldset disabled={pending} className="flex flex-col gap-4">
        {INPUTS.map(({ id, label, ...input }) => (
          <Field key={id} id={id} label={label} error={errors[id]}>
            <Input
              {...fieldProps(id, errors[id])}
              {...input}
              maxLength={200}
              defaultValue={state.values?.[id]}
            />
          </Field>
        ))}
        <Field id="message" label="Message (optional)" error={errors.message}>
          <Textarea
            {...fieldProps("message", errors.message)}
            rows={4}
            maxLength={2000}
            placeholder="What would you like to see?"
            className="resize-y text-base md:text-base"
            defaultValue={state.values?.message}
            onChange={(event) => setLength(event.target.value.length)}
          />
          {length > 1800 && <p className="text-right text-sm text-muted-foreground">{length}/2000</p>}
        </Field>
        {/* Honeypot: people never see or reach it. */}
        <div aria-hidden="true" className="absolute -left-[9999px]">
          <input type="text" name="nickname" tabIndex={-1} autoComplete="off" />
        </div>
      </fieldset>
      <SubmitButton pending={pending} label="Send demo request" busy="Sending…" />
    </form>
  );
}
