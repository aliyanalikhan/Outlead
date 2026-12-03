"use client";

import { useState } from "react";
import { SaveRow, useSave } from "@/components/setup/fields";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DAYS } from "@/lib/setup-options";
import { saveScheduleAction } from "@/server/setup/actions";

export function ScheduleForm({
  campaignId,
  days,
  useSystemSchedule,
  timezone,
  workingHours,
}: {
  campaignId: number;
  days: string[];
  useSystemSchedule: boolean;
  timezone: string | null;
  workingHours: string | null;
}) {
  const { state, pending, form } = useSave(saveScheduleAction);
  const [picked, setPicked] = useState(days);
  const [system, setSystem] = useState(useSystemSchedule);
  return (
    <form {...form} className="flex flex-col gap-5">
      <input type="hidden" name="campaignId" value={campaignId} />
      <div className="flex items-center gap-2">
        <Checkbox
          id="useSystemSchedule"
          name="useSystemSchedule"
          checked={system}
          onCheckedChange={(v) => setSystem(v === true)}
        />
        <Label htmlFor="useSystemSchedule">Use the default sending schedule</Label>
      </div>
      <fieldset disabled={system} className="flex flex-wrap gap-2 disabled:opacity-50">
        <legend className="mb-2 text-sm font-semibold">Send days</legend>
        {DAYS.map((d) => (
          <div key={d.value} className="flex items-center gap-2 rounded-full border px-3 py-1.5 has-[[data-state=checked]]:border-foreground">
            <Checkbox
              id={`day-${d.value}`}
              name="days"
              value={d.value}
              disabled={system}
              checked={picked.includes(d.value)}
              onCheckedChange={(v) =>
                setPicked((p) => (v === true ? [...p, d.value] : p.filter((x) => x !== d.value)))
              }
            />
            <Label htmlFor={`day-${d.value}`}>{d.label}</Label>
          </div>
        ))}
        {!system && picked.length === 0 && (
          <p className="w-full text-sm text-destructive">Pick at least one send day. To stop sending, pause the campaign.</p>
        )}
      </fieldset>
      <p className="text-sm text-muted-foreground">
        Sending hours: {workingHours ?? "set automatically"}
        {timezone ? ` (${timezone})` : ""}
      </p>
      <SaveRow pending={pending} state={state} />
    </form>
  );
}
