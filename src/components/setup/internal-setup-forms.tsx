"use client";

import { useActionState } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import {
  saveInternalProfileAction,
  saveInternalScheduleAction,
  saveInternalTargetingAction,
  saveStepAction,
} from "@/server/internal/actions";

export function InternalProfileForm({
  about,
  facts,
  avoid,
  meetingLink,
  postalAddress,
}: {
  about: string;
  facts: string;
  avoid: string;
  meetingLink: string;
  postalAddress: string;
}) {
  const [state, action, pending] = useActionState(saveInternalProfileAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <Field id="ip-about" label="About your company">
        <textarea
          id="ip-about"
          name="about"
          rows={3}
          defaultValue={about}
          placeholder="What your company does, who you help, and what makes you different."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <Field id="ip-facts" label="Key facts & proof points">
        <textarea
          id="ip-facts"
          name="facts"
          rows={3}
          defaultValue={facts}
          placeholder="Metrics, notable clients, pricing range, turnaround times, guarantees."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <Field id="ip-avoid" label="Things to avoid">
        <textarea
          id="ip-avoid"
          name="avoid"
          rows={2}
          defaultValue={avoid}
          placeholder="Claims, words, or competitors the AI should never mention."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <Field id="ip-link" label="Booking / meeting link (optional)">
        <Input id="ip-link" name="meetingLink" type="url" defaultValue={meetingLink} placeholder="https://cal.com/your-link" />
      </Field>
      <Field id="ip-address" label="Business postal address (shown under every email)">
        <Input
          id="ip-address"
          name="postalAddress"
          defaultValue={postalAddress}
          placeholder="Acme Inc, 123 Main St, Austin, TX 78701"
        />
      </Field>
      <div className="max-w-[220px]">
        <SubmitButton pending={pending} label="Save company profile" busy="Saving…" />
      </div>
    </form>
  );
}

export function InternalTargetingForm({
  campaignId,
  offer,
  targetingBrief,
  instructions,
}: {
  campaignId: string;
  offer: string;
  targetingBrief: string;
  instructions: string;
}) {
  const [state, action, pending] = useActionState(saveInternalTargetingAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <Field id="it-offer" label="Offer">
        <textarea
          id="it-offer"
          name="offer"
          rows={2}
          defaultValue={offer}
          placeholder="What value are you pitching to this audience?"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <Field id="it-brief" label="Who to target (roles, niche, region, size)">
        <textarea
          id="it-brief"
          name="targetingBrief"
          rows={3}
          defaultValue={targetingBrief}
          placeholder="e.g. Founders of US video production agencies and creator brands, 5–50 people."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <Field id="it-inst" label="Tone & writing instructions">
        <textarea
          id="it-inst"
          name="instructions"
          rows={2}
          defaultValue={instructions}
          placeholder="Keep it casual, under 80 words, one simple question."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <div className="max-w-[220px]">
        <SubmitButton pending={pending} label="Save targeting" busy="Saving…" />
      </div>
    </form>
  );
}

const DAYS = [
  ["mon", "Mon"],
  ["tue", "Tue"],
  ["wed", "Wed"],
  ["thu", "Thu"],
  ["fri", "Fri"],
  ["sat", "Sat"],
  ["sun", "Sun"],
] as const;

export function InternalScheduleForm({
  campaignId,
  sendDays,
  dailyLimit,
  timezone,
  sendStartHour,
  sendEndHour,
}: {
  campaignId: string;
  sendDays: string[];
  dailyLimit: number;
  timezone: string;
  sendStartHour: number;
  sendEndHour: number;
}) {
  const [state, action, pending] = useActionState(saveInternalScheduleAction, {});
  const active = new Set(sendDays.map((d) => d.toLowerCase()));
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <div>
        <p className="mb-2 text-sm font-medium">Allowed sending days</p>
        <div className="flex flex-wrap gap-2">
          {DAYS.map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm">
              <input type="checkbox" name="sendDays" value={key} defaultChecked={active.has(key)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
      <Field id="is-tz" label="Your leads' time zone">
        <Input id="is-tz" name="timezone" list="is-tz-list" defaultValue={timezone} placeholder="America/New_York" required />
        <datalist id="is-tz-list">
          {Intl.supportedValuesOf("timeZone").map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
      </Field>
      <div className="flex gap-3">
        <Field id="is-start" label="Send from (hour, 0-23)">
          <Input id="is-start" name="sendStartHour" type="number" min={0} max={23} defaultValue={sendStartHour} required />
        </Field>
        <Field id="is-end" label="Until (hour, 1-24)">
          <Input id="is-end" name="sendEndHour" type="number" min={1} max={24} defaultValue={sendEndHour} required />
        </Field>
      </div>
      <Field id="is-limit" label="Max emails per day for this campaign">
        <Input id="is-limit" name="dailyLimit" type="number" min={0} max={200} defaultValue={dailyLimit} required />
      </Field>
      <div className="max-w-[220px]">
        <SubmitButton pending={pending} label="Save schedule" busy="Saving…" />
      </div>
    </form>
  );
}

export function InternalStepForm({
  campaignId,
  stepNumber,
  delayDays,
  subjectTemplate,
  bodyTemplate,
  useAi,
}: {
  campaignId: string;
  stepNumber: number;
  delayDays: number;
  subjectTemplate: string;
  bodyTemplate: string;
  useAi: boolean;
}) {
  const [state, action, pending] = useActionState(saveStepAction, {});
  return (
    <form action={action} className="flex flex-col gap-3 rounded-[10px] border p-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="stepNumber" value={stepNumber} />
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Step {stepNumber}</h3>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input type="checkbox" name="useAi" defaultChecked={useAi} />
          AI personalization
        </label>
      </div>
      <FormAlert message={state.error ?? ""} />
      {state.ok && <FormAlert neutral message={state.ok} />}
      <Field id={`st-delay-${stepNumber}`} label="Delay after previous step (days)">
        <Input id={`st-delay-${stepNumber}`} name="delayDays" type="number" min={0} max={60} defaultValue={delayDays} />
      </Field>
      <Field id={`st-subj-${stepNumber}`} label="Subject template">
        <Input id={`st-subj-${stepNumber}`} name="subjectTemplate" defaultValue={subjectTemplate} />
      </Field>
      <Field id={`st-body-${stepNumber}`} label="Body template">
        <textarea
          id={`st-body-${stepNumber}`}
          name="bodyTemplate"
          rows={4}
          defaultValue={bodyTemplate}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </Field>
      <div className="max-w-[180px]">
        <SubmitButton pending={pending} label={`Save step ${stepNumber}`} busy="Saving…" />
      </div>
    </form>
  );
}
