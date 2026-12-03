"use client";

import { useState } from "react";
import { Field } from "@/components/auth/auth-ui";
import { CharCounter, NativeSelect, SaveRow, useSave } from "@/components/setup/fields";
import { Textarea } from "@/components/ui/textarea";
import { INSTRUCTIONS_LIMIT, LANGUAGES } from "@/lib/setup-options";
import { saveEmailSequenceAction } from "@/server/setup/actions";

export function EmailForm({
  campaignId,
  ownInstructions,
  followupInstructions,
  language,
  profileChars,
  followups,
}: {
  campaignId: number;
  ownInstructions: string;
  followupInstructions: string;
  language: string;
  /** Characters the company facts add to the instructions. */
  profileChars: number;
  followups: string;
}) {
  const { state, pending, form } = useSave(saveEmailSequenceAction);
  const [own, setOwn] = useState(ownInstructions);
  const [followup, setFollowup] = useState(followupInstructions);
  // The blank line between the company facts and your own text counts too.
  const used = own.length + profileChars + (own && profileChars ? 2 : 0);
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      <Field id="instructions" label="Email instructions">
        <Textarea id="instructions" name="instructions" rows={8} value={own} onChange={(e) => setOwn(e.target.value)} />
        <CharCounter used={used} limit={INSTRUCTIONS_LIMIT} what="characters, including your company facts" />
      </Field>
      <p className="text-sm text-muted-foreground">
        The facts from your Company profile are added to these instructions and count toward the 3,000 limit.
        Saving can take up to a minute while the text is checked.
      </p>
      <Field id="followupInstructions" label="Follow-up instructions" helper={followups}>
        <Textarea
          id="followupInstructions"
          name="followupInstructions"
          rows={5}
          value={followup}
          onChange={(e) => setFollowup(e.target.value)}
        />
        <CharCounter used={followup.length} limit={INSTRUCTIONS_LIMIT} />
      </Field>
      <div className="max-w-[320px]">
        <Field id="language" label="Language">
          <NativeSelect id="language" name="language" defaultValue={language || "auto"}>
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <SaveRow pending={pending} state={state} />
    </form>
  );
}
