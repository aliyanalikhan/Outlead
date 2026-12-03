"use client";

import { useState } from "react";
import { Field } from "@/components/auth/auth-ui";
import { NativeSelect, SaveRow, useSave } from "@/components/setup/fields";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AUTO_REPLY_DELAYS, MAX_CC } from "@/lib/setup-options";
import { saveAutoReplyAction } from "@/server/setup/actions";

export function AutoReplyForm({
  autoReplyEnabled,
  delayMinutes,
  ccEmails,
}: {
  autoReplyEnabled: boolean;
  delayMinutes: number;
  ccEmails: string[];
}) {
  const { state, pending, form } = useSave(saveAutoReplyAction);
  const [enabled, setEnabled] = useState(autoReplyEnabled);
  return (
    <form {...form} className="flex max-w-[480px] flex-col gap-4">
      <div className="flex items-center gap-2">
        <Checkbox
          id="autoReplyEnabled"
          name="autoReplyEnabled"
          checked={enabled}
          onCheckedChange={(v) => setEnabled(v === true)}
        />
        <Label htmlFor="autoReplyEnabled">Reply to interested leads automatically</Label>
      </div>
      <Field id="delayMinutes" label="Reply delay">
        <NativeSelect id="delayMinutes" name="delayMinutes" defaultValue={delayMinutes}>
          {AUTO_REPLY_DELAYS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field id="ccEmails" label="CC addresses" helper={`One per line or separated by commas, up to ${MAX_CC}.`}>
        <Textarea id="ccEmails" name="ccEmails" rows={3} defaultValue={ccEmails.join("\n")} />
      </Field>
      <p className="text-sm text-muted-foreground">
        Replies are sent from the campaign&apos;s mailbox. You can still answer by hand in the Inbox.
      </p>
      <SaveRow pending={pending} state={state} />
    </form>
  );
}
