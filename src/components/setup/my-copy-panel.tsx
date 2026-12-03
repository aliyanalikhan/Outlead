"use client";

import { useState } from "react";
import { Field, FormAlert } from "@/components/auth/auth-ui";
import { CharCounter, SaveRow, useSave } from "@/components/setup/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { findUnknownVariables, MY_COPY_LIMITS, MY_COPY_VARIABLES } from "@/lib/setup-options";
import { saveMyCopyAction, setMyCopySourceAction } from "@/server/setup/actions";

// Outlead's own sentences by warning code. Anything else gets the fallback.
const WARNING: Record<string, string> = {
  unknown_variable: "Your email uses a variable we don't know.",
  link: "Links, domains and addresses aren't allowed in the email.",
  moderation_blocked: "Part of this text didn't pass our content check.",
};

export function MyCopyPanel({
  campaignId,
  mode,
  source,
  subject,
  body,
  warnings,
  stopped,
}: {
  campaignId: number;
  mode: "instructions" | "my_copy";
  source: "project" | "campaign";
  subject: string;
  body: string;
  warnings: { code: string | null; field: string | null; token: string | null }[];
  stopped: { sent: number; bounced: number } | null;
}) {
  const save = useSave(saveMyCopyAction);
  const sourceSave = useSave(setMyCopySourceAction);
  const [typed, setTyped] = useState({ mode, subject, body });
  const shared = source === "project";
  const unknown = findUnknownVariables(`${typed.subject}\n${typed.body}`);
  const codes = save.state.warnings ?? warnings.map((w) => w.code ?? "");
  const sentences = [...new Set(codes.map((c) => WARNING[c] ?? "Check this text before it is sent."))];

  return (
    <div className="flex flex-col gap-4">
      {stopped && (
        <FormAlert
          message={`We switched back to emails written from your instructions: ${stopped.bounced} of ${stopped.sent} emails with your copy bounced. Check the text before using it again.`}
        />
      )}
      <form {...sourceSave.form} className="flex flex-col items-start gap-2">
        <input type="hidden" name="campaignId" value={campaignId} />
        <p className="text-sm">
          Using {shared ? "your project's shared copy" : "this campaign's own copy"}.
        </p>
        <FormAlert message={sourceSave.state.error ?? ""} />
        <Button type="submit" name="source" value={shared ? "campaign" : "project"} variant="outline" disabled={sourceSave.pending}>
          {sourceSave.pending ? "Switching…" : shared ? "Use this campaign's own copy" : "Use the shared copy"}
        </Button>
      </form>
      <form {...save.form} className="flex flex-col gap-4">
        <input type="hidden" name="campaignId" value={campaignId} />
        <fieldset disabled={shared} className="flex flex-col gap-2 text-sm">
          <legend className="mb-2 font-semibold">How emails are written</legend>
          {[
            ["instructions", "Write from my instructions"],
            ["my_copy", "Use my own copy"],
          ].map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="mode"
                value={value}
                checked={typed.mode === value}
                onChange={() => setTyped((t) => ({ ...t, mode: value as "instructions" | "my_copy" }))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {typed.mode === "my_copy" && (
          <p className="text-sm text-muted-foreground">
            About 1 in 10 leads still get an email written from your instructions, so you can compare the two.
          </p>
        )}
        <Field id="subject" label="Subject">
          <Input
            id="subject"
            name="subject"
            readOnly={shared}
            maxLength={MY_COPY_LIMITS.subject}
            value={typed.subject}
            onChange={(e) => setTyped((t) => ({ ...t, subject: e.target.value }))}
          />
          <CharCounter used={typed.subject.length} limit={MY_COPY_LIMITS.subject} />
        </Field>
        <Field id="body" label="Email">
          <Textarea
            id="body"
            name="body"
            rows={10}
            readOnly={shared}
            maxLength={MY_COPY_LIMITS.body}
            value={typed.body}
            onChange={(e) => setTyped((t) => ({ ...t, body: e.target.value }))}
          />
          <CharCounter used={typed.body.length} limit={MY_COPY_LIMITS.body} />
        </Field>
        <p className="text-sm break-words text-muted-foreground">
          Variables: {MY_COPY_VARIABLES.map((v) => `{{${v}}}`).join(" ")}. Add a fallback like {"{{first_name|there}}"}.
        </p>
        {unknown.length > 0 && <FormAlert message={`Unknown variables: ${unknown.join(" ")}`} />}
        {sentences.length > 0 && (
          <ul role="status" className="list-disc pl-5 text-sm text-destructive">
            {sentences.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
        {shared ? (
          <p className="text-sm text-muted-foreground">
            The shared copy can&apos;t be edited here. Switch to this campaign&apos;s own copy to change it.
          </p>
        ) : (
          <SaveRow pending={save.pending} state={save.state} label="Save my copy" />
        )}
      </form>
    </div>
  );
}
