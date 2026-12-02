"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { Field, fieldProps, FormAlert, SubmitButton } from "@/components/auth/auth-ui";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { createProjectAction, setAutoManageAction, setBudgetAction } from "@/server/outreach/actions";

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

export function BudgetForm({ current }: { current: number }) {
  const [state, action, pending] = useActionState(setBudgetAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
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
          required
        />
      </Field>
      <SubmitButton pending={pending} label="Save budget" busy="Saving…" />
    </form>
  );
}

export function AutoManageForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(setAutoManageAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormAlert message={state.error ?? ""} />
      <div className="flex items-start gap-2.5">
        <Checkbox key={String(enabled)} id="autoManage" name="autoManage" defaultChecked={enabled} className="mt-0.5" />
        <div className="flex flex-col gap-1">
          <label htmlFor="autoManage" className="text-sm font-medium leading-none">
            Auto-manage campaigns
          </label>
          <p className="text-sm text-muted-foreground">
            When on, campaigns can start on their own and share your daily budget. Spending stays within your
            reserved credit.
          </p>
        </div>
      </div>
      <div className="max-w-[320px]">
        <SubmitButton pending={pending} label="Save" busy="Saving…" />
      </div>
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
