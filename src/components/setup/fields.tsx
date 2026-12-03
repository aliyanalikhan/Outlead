"use client";

import { startTransition, useActionState, type ComponentProps, type FormEvent } from "react";
import { FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import type { FormState } from "@/server/outreach/run";

/** useActionState without React's form reset, so a refused save never throws away what was typed. */
export function useSave(save: (prev: FormState, formData: FormData) => Promise<FormState>) {
  const [state, dispatch, pending] = useActionState(save, {});
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(data));
  };
  return { state, pending, form: { action: dispatch, onSubmit } };
}

export function NativeSelect(props: ComponentProps<"select">) {
  return (
    <select
      className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
      {...props}
    />
  );
}

export function CharCounter({ used, limit, what = "characters" }: { used: number; limit: number; what?: string }) {
  const over = used - limit;
  return (
    <p className={`text-xs ${over > 0 ? "text-destructive" : "text-muted-foreground"}`}>
      <span className="font-mono">
        {used} of {limit}
      </span>{" "}
      {what}
      {over > 0 && ` · ${over} too many`}
    </p>
  );
}

export function SaveRow({ pending, state, label = "Save changes" }: { pending: boolean; state: FormState; label?: string }) {
  return (
    <div className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      {state.ok && !pending && <FormAlert neutral message="Saved." />}
      <div className="max-w-[240px]">
        <SubmitButton pending={pending} label={label} busy="Saving…" />
      </div>
    </div>
  );
}
