"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ensureAccount } from "@/db/ensure-account";
import { Busy, InsufficientCredits } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { ProviderError } from "@/server/explee/client";
import { runJobsSoon } from "@/server/jobs/run";
import { hit } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { findEmail, searchPeople, type Lead } from "./service";

export type SearchState = { leads?: Lead[]; error?: string; values?: Record<string, string> };
export type EmailState = { email?: string | null; error?: string };

const text = z.string().trim().min(1).max(200);
// The provider only understands two-letter country codes; a name like "Germany" matches nothing.
const country = z.string().trim().toUpperCase().regex(/^([A-Z]{2})?$/);
const searchInput = z.object({ jobTitle: text, company: text, country: country.optional() });
const personInput = z.object({ first_name: text, last_name: text, company_domain: text });

const message = (error: unknown) => {
  if (error instanceof InsufficientCredits) return "Not enough credit. Top up on the Billing page.";
  if (error instanceof AccountSuspended) return "Your account is suspended. Contact support.";
  if (error instanceof Busy) return "Too many requests are running. Please try again in a moment.";
  if (error instanceof ProviderError && error.status === 429) {
    return "We're busy right now. Please try again in a moment.";
  }
  console.error("Lead request failed:", error instanceof Error ? error.message : error);
  return "Something went wrong. Please try again in a moment.";
};

/** Signed-in account, limited so one customer cannot use up the shared provider limits. */
async function caller() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  return (await hit(`leads:${accountId}`, 20, 60)) ? accountId : undefined;
}

const SLOW_DOWN = "Too many requests. Please wait a minute.";

export async function searchLeads(_prev: SearchState, formData: FormData): Promise<SearchState> {
  // Echoed back so the form keeps what was typed.
  const values = Object.fromEntries(
    ["jobTitle", "company", "country"].map((key) => [key, String(formData.get(key) ?? "")]),
  );
  const accountId = await caller();
  if (!accountId) return { values, error: SLOW_DOWN };
  const input = searchInput.safeParse(values);
  if (!input.success) {
    return {
      values,
      error: "Enter a job title, describe the companies, and use a two-letter country code such as DE.",
    };
  }
  try {
    return { values, leads: await searchPeople(accountId, input.data) };
  } catch (error) {
    return { values, error: message(error) };
  } finally {
    revalidatePath("/app/billing");
    runJobsSoon();
  }
}

export async function lookUpEmail(_prev: EmailState, formData: FormData): Promise<EmailState> {
  const accountId = await caller();
  if (!accountId) return { error: SLOW_DOWN };
  const input = personInput.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: "This person has no company website to search." };
  try {
    return { email: await findEmail(accountId, input.data) };
  } catch (error) {
    return { error: message(error) };
  } finally {
    runJobsSoon();
  }
}
