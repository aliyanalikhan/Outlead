"use server";

import { REAIM_WARNING, splitLines } from "@/lib/setup-options";
import {
  getCampaign,
  setMyCopySource,
  updateAutoReply,
  updateCampaign,
  updateMyCopy,
} from "@/server/gateway";
import { type FormState, runAction } from "@/server/outreach/run";
import { OutreachError } from "@/server/outreach/service";
import { composeInstructions, splitInstructions } from "./instructions";
import { getProfile, saveProfile } from "./profile";
import { changedTargeting, readTargeting } from "./targeting";

export type SetupFormState = FormState;

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").replace(/\r\n/g, "\n").trim();
const campaignOf = (formData: FormData) => Number(formData.get("campaignId"));

function compose(profile: Parameters<typeof composeInstructions>[0], own: string) {
  const composed = composeInstructions(profile, own);
  if (!composed.ok) {
    throw new OutreachError(
      `Your instructions and company profile are ${composed.overBy} characters over the 3,000 limit.`,
    );
  }
  return composed.text;
}

const save = (page: string, task: (accountId: string) => Promise<void>) =>
  runAction("", task, [`/app/setup/${page}`]);

export async function saveProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const campaignId = campaignOf(formData);
  // The Overview too: its onboarding card holds this form.
  return runAction("", async (accountId) => {
    const profile = await saveProfile(accountId, {
      about: text(formData, "about"),
      facts: text(formData, "facts"),
      avoid: text(formData, "avoid"),
      meetingLink: text(formData, "meetingLink"),
    });
    if (!campaignId) return;
    const { brief } = await getCampaign(accountId, campaignId);
    const { customInstructions } = splitInstructions(brief.instructions);
    await updateCampaign(accountId, campaignId, { instructions: compose(profile, customInstructions) });
  }, ["/app", "/app/setup/company"]);
}

export async function saveTargetingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const campaignId = campaignOf(formData);
  return save("targeting", async (accountId) => {
    const campaign = await getCampaign(accountId, campaignId);
    if (!campaign.targetingEditable) throw new OutreachError("This campaign's targeting can't be changed.");
    const changed = changedTargeting(campaign.definition, readTargeting(formData));
    if (Object.keys(changed).length === 0) throw new OutreachError("Nothing changed.");
    // Checked here, not only in the page: re-aiming drops leads.
    if (formData.get("confirmReaim") !== "on") throw new OutreachError(REAIM_WARNING);
    await updateCampaign(accountId, campaignId, changed);
  });
}

export async function saveScheduleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return save("schedule", async (accountId) => {
    if (formData.get("useSystemSchedule") === "on") {
      await updateCampaign(accountId, campaignOf(formData), { useSystemSchedule: true });
      return;
    }
    const days = [...new Set(formData.getAll("days").map(String))];
    if (days.length === 0) throw new OutreachError("Pick at least one send day. To stop sending, pause the campaign.");
    await updateCampaign(accountId, campaignOf(formData), {
      sendDays: days as ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[],
      useSystemSchedule: false,
    });
  });
}

export async function saveEmailSequenceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return save("email", async (accountId) => {
    const own = splitInstructions(text(formData, "instructions")).customInstructions;
    await updateCampaign(accountId, campaignOf(formData), {
      instructions: compose(await getProfile(accountId), own),
      followupInstructions: text(formData, "followupInstructions"),
      language: text(formData, "language") || "auto",
    });
  });
}

export async function saveMyCopyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  let warnings: string[] = [];
  const result = await save("email", async (accountId) => {
    const mode = text(formData, "mode");
    const body = text(formData, "body");
    if (mode === "my_copy" && !body) throw new OutreachError("Write your email before switching to your own copy.");
    const saved = await updateMyCopy(accountId, campaignOf(formData), {
      mode,
      subject: text(formData, "subject"),
      body,
    });
    warnings = saved.warnings.map((w) => w.code ?? "");
  });
  return { ...result, warnings };
}

export async function setMyCopySourceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const source = formData.get("source") === "project" ? "project" : "campaign";
  return save("email", (accountId) => setMyCopySource(accountId, campaignOf(formData), source));
}

export async function saveAutoReplyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return save("auto-replies", (accountId) =>
    updateAutoReply(accountId, {
      autoReplyEnabled: formData.get("autoReplyEnabled") === "on",
      delayMinutes: Number(formData.get("delayMinutes") ?? 0),
      ccEmails: splitLines(text(formData, "ccEmails"), /[\n,]/),
    }),
  );
}
