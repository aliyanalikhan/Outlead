"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Field, fieldProps, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { estimateSentence } from "@/lib/review";
import { createCampaignAction, createProjectAction, setBudgetAction } from "@/server/outreach/actions";

export function ProjectForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState(createProjectAction, {});
  return (
    <form action={action} className="flex max-w-[480px] flex-col gap-4 rounded-[12px] border bg-card p-6">
      <FormAlert message={state.error ?? notice ?? ""} />
      <p className="text-sm text-muted-foreground">
        Enter your company website. Outlead studies it and suggests campaigns. Nothing is sent until you set
        a daily budget.
      </p>
      <Field id="domain" label="Company website">
        <Input
          {...fieldProps("domain")}
          placeholder="acme.com"
          maxLength={200}
          defaultValue={state.value}
          required
        />
      </Field>
      <SubmitButton pending={pending} label="Create project" busy="Creating…" />
    </form>
  );
}

export function NewCampaignForm() {
  const [state, action, pending] = useActionState(createCampaignAction, {});
  return (
    <form action={action} className="flex max-w-[560px] flex-col gap-4 rounded-[12px] border bg-card p-6">
      <FormAlert message={state.error ?? ""} />
      <Field id="name" label="Campaign name" helper="Describe the audience. We draft the targeting from it.">
        <Input
          {...fieldProps("name", undefined, true)}
          placeholder="Logistics companies in Germany"
          maxLength={80}
          defaultValue={state.fields?.name}
          required
        />
      </Field>
      <Field id="target_role" label="Who to reach (optional)">
        <Input
          {...fieldProps("target_role")}
          placeholder="Head of Operations"
          maxLength={2000}
          defaultValue={state.fields?.target_role}
        />
      </Field>
      <Field id="target_geography" label="Where (optional)">
        <Input
          {...fieldProps("target_geography")}
          placeholder="Germany, Austria"
          maxLength={2000}
          defaultValue={state.fields?.target_geography}
        />
      </Field>
      <Field id="offer" label="What you offer them (optional)">
        <Textarea id="offer" name="offer" rows={4} maxLength={2000} defaultValue={state.fields?.offer} />
      </Field>
      <SubmitButton pending={pending} label="Create campaign" busy="Creating… this can take a minute" />
    </form>
  );
}

export function BudgetForm({ current, emailsPerDollar }: { current: number; emailsPerDollar: number }) {
  const [state, action, pending] = useActionState(setBudgetAction, {});
  const [typed, setTyped] = useState<number>();
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      <input
        type="range"
        min={0}
        max={Math.max(50, current)}
        step={1}
        value={typed ?? current}
        onChange={(e) => {
          const value = Number(e.target.value);
          setTyped(value);
          const field = e.currentTarget.form?.elements.namedItem("budget");
          if (field instanceof HTMLInputElement) field.value = String(value);
        }}
        aria-label="Daily budget slider"
        className="w-full cursor-pointer accent-foreground"
      />
      <Field id="budget" label="Daily budget (USD, 0 stops sending)">
        {/* The key resets the field when the saved budget changes. */}
        <Input
          key={current}
          {...fieldProps("budget")}
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          defaultValue={state.error ? state.value : current}
          onChange={(e) => setTyped(Number(e.target.value))}
          required
        />
      </Field>
      <p className="text-sm text-muted-foreground">{estimateSentence(typed ?? current, emailsPerDollar)}</p>
      <SubmitButton pending={pending} label="Save budget" busy="Saving…" />
    </form>
  );
}

/** Re-reads the page while the company analysis runs. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
