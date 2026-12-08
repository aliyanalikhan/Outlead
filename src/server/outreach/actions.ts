"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { applyProfile } from "@/server/setup/apply-profile";
import {
  approveCampaign,
  campaignAction,
  createCampaign,
  importCampaignLeads,
  resumeCampaign,
  startSearch,
} from "@/server/gateway";
import { toDomain } from "./domain";
import { type FormState, runAction } from "./run";
import { createProject, OutreachError, setAutoManage, setDailyBudget } from "./service";

export type { FormState };

const campaignPages = (id: number) => ["/app", "/app/campaigns", `/app/campaigns/${id}`];

export async function createProjectAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const value = String(formData.get("domain") ?? "");
  const domain = toDomain(value);
  if (!domain) return { value, error: "Enter your company website, such as acme.com." };
  return runAction(value, (accountId) => createProject(accountId, domain, { reviewFirst: true }), [
    "/app",
    "/app/campaigns",
  ]);
}

export type NewCampaignState = FormState & { fields?: Record<string, string> };

export async function createCampaignAction(_prev: NewCampaignState, formData: FormData): Promise<NewCampaignState> {
  const fields = Object.fromEntries(
    ["name", "offer", "target_role", "target_geography"].map((k) => [k, String(formData.get(k) ?? "")]),
  );
  let id = 0;
  const res = await runAction(
    "",
    async (accountId) => {
      id = await createCampaign(accountId, fields);
    },
    ["/app", "/app/campaigns"],
  );
  // Outside runAction, which would catch the redirect.
  if (id) redirect(`/app/campaigns/${id}`);
  return { ...res, fields };
}

export async function setBudgetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const value = String(formData.get("budget") ?? "").trim();
  if (!/^\d{1,5}$/.test(value)) return { value, error: "Enter a whole number of dollars, or 0 to stop." };
  return runAction(value, (accountId) => setDailyBudget(accountId, Number(value)), ["/app", "/app/campaigns"]);
}

const autoManageSchema = z.union([z.literal("on"), z.null()]);

/** Auto-manage starts and approves campaigns on its own, so customers can only switch it off. */
export async function setAutoManageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = autoManageSchema.safeParse(formData.get("autoManage"));
  if (!parsed.success) return { error: "Invalid auto-manage value." };
  return runAction("", async (accountId) => {
    if (parsed.data === "on") {
      throw new OutreachError("Auto-manage stays off so nothing is sent before you approve it.");
    }
    await setAutoManage(accountId, false);
  });
}

export async function approveCampaignAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  const value = String(formData.get("budget") ?? "").trim();
  if (!/^\d{1,5}$/.test(value)) return { value, error: "Enter a whole number of dollars." };
  return runAction(value, (accountId) => approveCampaign(accountId, id, Number(value)), campaignPages(id));
}

export async function startSearchAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  return runAction(
    "",
    async (accountId) => {
      await applyProfile(accountId, id);
      await startSearch(accountId, id);
    },
    campaignPages(id),
  );
}

export async function resumeCampaignAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  return runAction("", (accountId) => resumeCampaign(accountId, id), campaignPages(id));
}

export async function campaignActionForm(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("campaignId"));
  const action = z.enum(["stop", "archive", "unarchive"]).safeParse(formData.get("action"));
  if (!action.success) return { error: "Invalid campaign action." };
  return runAction("", (accountId) => campaignAction(accountId, id, action.data), campaignPages(id));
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
  const res = await runAction(
    "",
    async (accountId) => {
      counts = await importCampaignLeads(accountId, id, rows);
    },
    campaignPages(id),
  );
  return res.error ? res : { ...res, ...counts };
}
