"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ensureAccount } from "@/db/ensure-account";
import { Busy, InsufficientCredits } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { approveCampaign, campaignAction, importCampaignLeads, updateCampaign } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { runJobsSoon } from "@/server/jobs/run";
import { hit } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { toDomain } from "./domain";
import { createProject, OutreachError, setAutoManage, setDailyBudget } from "./service";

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
    if (error instanceof AccountSuspended) {
      return { value, error: "Your account is suspended. Contact support." };
    }
    if (error instanceof Busy) {
      return { value, error: "Too many requests are running. Please try again in a moment." };
    }
    if (error instanceof GatewayError || error instanceof NotFound) {
      return { value, error: error.message };
    }
    console.error("Outreach request failed:", error instanceof Error ? error.message : error);
    return { value, error: "Something went wrong. Please try again in a moment." };
  } finally {
    revalidatePath("/app/campaigns");
    runJobsSoon();
  }
}

export async function createProjectAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const value = String(formData.get("domain") ?? "");
  const domain = toDomain(value);
  if (!domain) return { value, error: "Enter your company website, such as acme.com." };
  return run(value, (accountId) => createProject(accountId, domain, { reviewFirst: true }));
}

export async function setBudgetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const value = String(formData.get("budget") ?? "").trim();
  if (!/^\d{1,5}$/.test(value)) return { value, error: "Enter a whole number of dollars, or 0 to stop." };
  return run(value, (accountId) => setDailyBudget(accountId, Number(value)));
}

const autoManageSchema = z.union([z.literal("on"), z.null()]);

export async function setAutoManageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = autoManageSchema.safeParse(formData.get("autoManage"));
  if (!parsed.success) return { error: "Invalid auto-manage value." };
  const enabled = parsed.data === "on";
  return run(enabled ? "on" : "", (accountId) => setAutoManage(accountId, enabled));
}

export async function campaignActionForm(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  const action = String(formData.get("action") ?? "");
  if (!["start", "stop", "archive", "unarchive"].includes(action)) {
    return { error: "Invalid campaign action." };
  }
  const res = await run("", (accountId) =>
    campaignAction(accountId, id, action as "start" | "stop" | "archive" | "unarchive"),
  );
  revalidatePath(`/app/campaigns/${id}`);
  return res;
}

export async function updateCampaignAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  const senderName = String(formData.get("senderName") ?? "").trim();
  const targeting = String(formData.get("targeting") ?? "").trim();
  const emailBrief = String(formData.get("emailBrief") ?? "").trim();
  const autoReply = formData.get("autoReplyEnabled") === "on";
  const res = await run("", (accountId) =>
    updateCampaign(accountId, id, {
      ...(senderName && { senderName }),
      ...(targeting && { targeting }),
      ...(emailBrief && { emailBrief }),
      autoReplyEnabled: autoReply,
    }),
  );
  revalidatePath(`/app/campaigns/${id}`);
  return res;
}

export async function importLeadsAction(
  _prev: FormState & { imported?: number; skipped?: number },
  formData: FormData,
): Promise<FormState & { imported?: number; skipped?: number }> {
  const id = Number(formData.get("campaignId"));
  const raw = String(formData.get("csv") ?? "").trim();
  if (!raw) return { error: "Paste CSV rows with an email column." };
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  const rows = lines
    .map((line) => line.split(",").map((c) => c.trim()))
    .filter((cols) => cols[0] && cols[0].includes("@"))
    .map(([email, first_name, last_name, company_name]) => ({
      email,
      ...(first_name && { first_name }),
      ...(last_name && { last_name }),
      ...(company_name && { company_name }),
    }));
  if (rows.length === 0) return { error: "No valid email rows found." };

  let counts = { imported: 0, skipped: 0 };
  const res = await run("", async (accountId) => {
    counts = await importCampaignLeads(accountId, id, rows);
  });
  revalidatePath(`/app/campaigns/${id}`);
  return res.error ? res : { ...res, ...counts };
}

export async function approveCampaignAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  const value = String(formData.get("budget") ?? "").trim();
  if (!/^\d{1,5}$/.test(value) || Number(value) < 2) {
    return { value, error: "Enter a whole number of dollars (at least $2)." };
  }
  const res = await run(value, (accountId) => approveCampaign(accountId, id, Number(value)));
  revalidatePath(`/app/campaigns/${id}`);
  return res;
}
