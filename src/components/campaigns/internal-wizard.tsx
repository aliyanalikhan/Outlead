"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  launchSuggestedCampaignAction,
  setInternalCampaignStatusAction,
  suggestCampaignsAction,
} from "@/server/internal/actions";
import type { SuggestedCampaign } from "@/server/internal/service";

function SuggestionCard({ suggestion }: { suggestion: SuggestedCampaign }) {
  const [state, action, pending] = useActionState(launchSuggestedCampaignAction, {});

  if (state.campaignId) {
    return (
      <div className="flex flex-col gap-3 rounded-[12px] border border-emerald-600/30 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{state.name}</h3>
          <Badge variant="outline">Ready to review</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Scanned <strong>{state.found ?? 0}</strong> businesses and verified{" "}
          <strong>{state.imported ?? 0}</strong> email leads ({state.skipped ?? 0} skipped). Nothing has been sent yet.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <form action={setInternalCampaignStatusAction}>
            <input type="hidden" name="campaignId" value={state.campaignId} />
            <input type="hidden" name="status" value="active" />
            <Button type="submit" size="sm">
              Start sending emails
            </Button>
          </form>
          <Button asChild variant="outline" size="sm">
            <Link href={`/app/campaigns/${state.campaignId}`}>Review leads &amp; upload more</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3 rounded-[12px] border bg-card p-5">
      <FormAlert message={state.error ?? ""} />
      <input type="hidden" name="name" value={suggestion.name} />
      <input type="hidden" name="offer" value={suggestion.offer} />
      <input type="hidden" name="instructions" value={suggestion.instructions} />
      <input type="hidden" name="searchQuery" value={suggestion.searchQuery} />
      <input type="hidden" name="subjectTemplate" value={suggestion.subjectTemplate} />
      <input type="hidden" name="bodyTemplate" value={suggestion.bodyTemplate} />

      <div>
        <h3 className="text-base font-semibold">{suggestion.name}</h3>
        <p className="mt-1 text-xs text-muted-foreground">Target: {suggestion.targetAudience}</p>
      </div>
      <p className="text-sm">{suggestion.offer}</p>
      <div className="rounded-md bg-muted/40 p-3 text-xs">
        <p className="font-medium text-foreground">Draft subject: {suggestion.subjectTemplate}</p>
        <p className="mt-1 whitespace-pre-line text-muted-foreground">{suggestion.bodyTemplate}</p>
      </div>
      <div className="max-w-[240px]">
        <SubmitButton pending={pending} label="Find verified leads" busy="Finding & verifying…" />
      </div>
    </form>
  );
}

export function InternalCampaignWizard() {
  const [state, action, pending] = useActionState(suggestCampaignsAction, {});

  return (
    <div className="flex max-w-[920px] flex-col gap-6">
      <form action={action} className="flex flex-col gap-4 rounded-[12px] border bg-card p-6">
        <div>
          <h2 className="text-base font-semibold">1. Tell us about your business</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Paste your website or describe what you offer. We&apos;ll analyze your business and suggest tailored
            outreach campaigns.
          </p>
        </div>
        <FormAlert message={state.error ?? ""} />
        <Field id="wiz-site" label="Website URL (optional)">
          <Input id="wiz-site" name="website" placeholder="https://yourcompany.com" />
        </Field>
        <Field id="wiz-details" label="What do you sell and who is your ideal customer?">
          <textarea
            id="wiz-details"
            name="details"
            rows={3}
            placeholder="We help video creators and media brands grow sponsorships and production output across the US."
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
        </Field>
        <div className="max-w-[260px]">
          <SubmitButton pending={pending} label="Suggest campaigns" busy="Analyzing business…" />
        </div>
      </form>

      {state.suggestions && state.suggestions.length > 0 && (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-base font-semibold">2. Choose a campaign to discover verified leads</h2>
            {state.summary && <p className="mt-1 text-sm text-muted-foreground">{state.summary}</p>}
          </div>
          <div className="grid gap-4">
            {state.suggestions.map((s) => (
              <SuggestionCard key={s.name} suggestion={s} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
