"use client";

import { useState } from "react";
import { Field } from "@/components/auth/auth-ui";
import { CharCounter, SaveRow, useSave } from "@/components/setup/fields";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { INSTRUCTIONS_LIMIT, PROFILE_BLOCK_LIMIT, PROFILE_LIMITS } from "@/lib/setup-options";
import { type CompanyProfileData, profileBlock } from "@/server/setup/instructions";
import { saveProfileAction } from "@/server/setup/actions";

const FIELDS = [
  { id: "about", label: "About your company", rows: 4, ask: "What do you sell, and who is it for?" },
  { id: "facts", label: "Facts the emails may use", rows: 5, ask: "Which results, customers or numbers may we mention?" },
  { id: "avoid", label: "Things to avoid", rows: 3, ask: "What should an email never say or promise?" },
] as const;

export function CompanyForm({
  campaignId,
  profile,
  ownChars,
}: {
  campaignId: number | null;
  profile: CompanyProfileData;
  /** Length of the selected campaign's own instructions. */
  ownChars: number;
}) {
  const { state, pending, form } = useSave(saveProfileAction);
  const [values, setValues] = useState(profile);
  const block = profileBlock(values).length;
  const set = (key: keyof CompanyProfileData, value: string) => setValues((v) => ({ ...v, [key]: value }));
  return (
    <form {...form} className="flex flex-col gap-4">
      {campaignId && <input type="hidden" name="campaignId" value={campaignId} />}
      {FIELDS.map((f) => (
        <Field key={f.id} id={f.id} label={f.label}>
          <Textarea id={f.id} name={f.id} rows={f.rows} placeholder={f.ask} value={values[f.id]} onChange={(e) => set(f.id, e.target.value)} />
          <CharCounter used={values[f.id].length} limit={PROFILE_LIMITS[f.id]} />
        </Field>
      ))}
      <Field id="meetingLink" label="Meeting link">
        <Input
          id="meetingLink"
          name="meetingLink"
          type="url"
          placeholder="https://"
          maxLength={PROFILE_LIMITS.meetingUrl}
          value={values.meetingLink}
          onChange={(e) => set("meetingLink", e.target.value)}
        />
      </Field>
      <div>
        <CharCounter used={block} limit={PROFILE_BLOCK_LIMIT} what="characters in your company profile" />
        {campaignId && (
          <CharCounter
            used={block + ownChars + (block && ownChars ? 2 : 0)}
            limit={INSTRUCTIONS_LIMIT}
            what="characters together with this campaign's instructions"
          />
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {campaignId
          ? "Saving also updates the selected campaign's email instructions. Other campaigns pick up your profile the next time you save their email sequence."
          : "Your profile is added to a campaign's email instructions when you start its lead search or save its email sequence."}
      </p>
      <SaveRow pending={pending} state={state} />
    </form>
  );
}
