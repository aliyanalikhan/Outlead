"use client";

import { useState } from "react";
import { Field, FormAlert } from "@/components/auth/auth-ui";
import { CharCounter, useSave } from "@/components/setup/fields";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { REAIM_WARNING, splitLines, TARGETING_LIST_LIMITS, TARGETING_TEXT_LIMITS } from "@/lib/setup-options";
import { saveTargetingAction } from "@/server/setup/actions";

const FIELDS = [
  ["offer", "What you offer", 3],
  ["customerProblem", "Customer problem", 3],
  ["targetRole", "Target role", 2],
  ["targetGeography", "Target geography", 2],
  ["targetCompanySize", "Target company size", 2],
  ["positiveCriteria", "Good signs (one per line)", 4],
  ["negativeCriteria", "Disqualifiers (one per line)", 4],
  ["exampleClients", "Example clients (one per line)", 4],
] as const;

type Key = (typeof FIELDS)[number][0];

export function TargetingForm({
  campaignId,
  editable,
  values,
}: {
  campaignId: number;
  editable: boolean;
  /** Lists arrive as one item per line. */
  values: Record<Key, string>;
}) {
  const { state, pending, form } = useSave(saveTargetingAction);
  const [typed, setTyped] = useState(values);
  const [confirming, setConfirming] = useState(false);
  const normal = (key: Key, value: string) =>
    key in TARGETING_LIST_LIMITS ? splitLines(value).join("\n") : value.trim();
  const changed = FIELDS.some(([key]) => normal(key, typed[key]) !== normal(key, values[key]));

  if (!editable) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert neutral message="This campaign's targeting can't be changed right now." />
        <dl className="grid gap-3 text-sm">
          {FIELDS.map(([key, label]) => (
            <div key={key}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-words whitespace-pre-wrap">{values[key] || "—"}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      {FIELDS.map(([key, label, rows]) => {
        const textLimit = key in TARGETING_TEXT_LIMITS ? TARGETING_TEXT_LIMITS[key as keyof typeof TARGETING_TEXT_LIMITS] : null;
        return (
          <Field key={key} id={key} label={label}>
            <Textarea
              id={key}
              name={key}
              rows={rows}
              maxLength={textLimit ?? undefined}
              value={typed[key]}
              onChange={(e) => {
                setTyped((v) => ({ ...v, [key]: e.target.value }));
                setConfirming(false);
              }}
            />
            {!textLimit && (
              <CharCounter
                used={splitLines(typed[key]).length}
                limit={TARGETING_LIST_LIMITS[key as keyof typeof TARGETING_LIST_LIMITS]}
                what="lines"
              />
            )}
          </Field>
        );
      })}
      <FormAlert message={state.error ?? ""} />
      {state.ok && !changed && <FormAlert neutral message="Saved." />}
      {confirming && changed ? (
        <div role="group" aria-label="Confirm targeting change" aria-describedby="reaim" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4">
          <p id="reaim" className="mb-3 text-sm">
            {REAIM_WARNING}
          </p>
          <input type="hidden" name="confirmReaim" value="on" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" autoFocus onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            {/* The key keeps the first button's click from submitting through this one. */}
            <Button key="confirm" type="submit" disabled={pending}>
              {pending ? "Saving…" : "Yes, save and restart the search"}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button key="review" type="button" disabled={!changed || pending} onClick={() => setConfirming(true)}>
            {changed ? "Save changes" : "No changes"}
          </Button>
        </div>
      )}
    </form>
  );
}
