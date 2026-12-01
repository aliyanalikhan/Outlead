"use server";

import { revalidatePath } from "next/cache";
import { ensureAccount } from "@/db/ensure-account";
import { InsufficientCredits } from "@/server/billing/charge";
import { hit } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { toDomain } from "./domain";
import { createProject, OutreachError, setDailyBudget } from "./service";

export type FormState = { error?: string; value?: string };

/** Signs the caller in, rate limits, runs, and turns failures into safe messages. */
async function run(value: string, task: (accountId: string) => Promise<void>): Promise<FormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  if (!(await hit(`outreach-write:${accountId}`, 10, 60))) {
    return { value, error: "Too many requests. Please wait a minute." };
  }
  try {
    await task(accountId);
    return { value };
  } catch (error) {
    if (error instanceof OutreachError) return { value, error: error.message };
    if (error instanceof InsufficientCredits) {
      return { value, error: "Not enough credit. Top up on the Billing page." };
    }
    console.error("Outreach request failed:", error instanceof Error ? error.message : error);
    return { value, error: "Something went wrong. Please try again in a moment." };
  } finally {
    revalidatePath("/app/campaigns");
  }
}

export async function createProjectAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const value = String(formData.get("domain") ?? "");
  const domain = toDomain(value);
  if (!domain) return { value, error: "Enter your company website, such as acme.com." };
  return run(value, (accountId) => createProject(accountId, domain));
}

export async function setBudgetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const value = String(formData.get("budget") ?? "").trim();
  if (!/^\d{1,5}$/.test(value)) return { value, error: "Enter a whole number of dollars, or 0 to stop." };
  return run(value, (accountId) => setDailyBudget(accountId, Number(value)));
}
