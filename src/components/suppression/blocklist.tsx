"use client";

import { Loader2 } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { FormAlert } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { blockEntriesAction, removeBlockedAction, type BlockState } from "@/server/internal/actions";

/** The add box. Only the lines that were not saved stay in it. */
export function BlockForm() {
  const [text, setText] = useState("");
  const [state, dispatch, pending] = useActionState(async (prev: BlockState, data: FormData) => {
    const result = await blockEntriesAction(prev, data);
    if (result.rest !== undefined) setText(result.rest);
    return result;
  }, {});
  // Submitted by hand so React does not reset the form after a refused save.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  };

  return (
    <form action={dispatch} onSubmit={onSubmit} className="rounded-[10px] border bg-card">
      <div className="flex flex-col gap-3 px-5 py-[18px]">
        <label htmlFor="entries" className="text-[15px] font-semibold">
          Emails or domains
        </label>
        <Textarea
          id="entries"
          name="entries"
          rows={4}
          required
          readOnly={pending}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"name@example.com\ncompetitor.com"}
          className="field-sizing-fixed font-mono"
        />
        <FormAlert message={state.error ?? ""} />
        {!pending && <FormAlert neutral message={state.status ?? ""} />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-[10px] border-t border-[#eeeeec] bg-[#fbfbfa] px-5 py-3">
        <span className="text-[12.5px] text-muted-foreground">
          One per line, up to 1,000. Unsubscribes and bounces are added for you.
        </span>
        <Button type="submit" disabled={pending} className="ml-auto h-auto px-3.5 py-[7px] text-[13.5px] font-medium">
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Saving…" : "Block entries"}
        </Button>
      </div>
    </form>
  );
}

export function RemoveButton({ id, value }: { id: string; value: string }) {
  const [state, action, pending] = useActionState(removeBlockedAction, {});
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const question = `Remove ${value} from do not contact? You will be able to email it again. Follow-ups that were stopped stay stopped.`;
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} aria-label={`Remove ${value}`}>
        Remove
      </Button>
      {state.error && (
        <p role="alert" className="text-[12.5px] text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
