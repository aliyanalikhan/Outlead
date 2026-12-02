"use server";

import { revalidatePath } from "next/cache";
import { ensureAccount } from "@/db/ensure-account";
import { REAIM_WARNING } from "@/lib/setup-options";
import { AccountSuspended } from "@/server/billing/rebalance";
import {
  getCampaign,
  listCampaigns,
  setMyCopySource,
  updateAutoReply,
  updateCampaign,
  updateMyCopy,
} from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";
import { composeInstructions, splitInstructions } from "./instructions";
import { getProfile, saveProfile } from "./profile";
import { hasTargetingChanged } from "./targeting";

export type SetupFormState = { error?: string; ok?: boolean };

function mapSetupError(error: unknown): SetupFormState {
  if (error instanceof AccountSuspended) return { error: "Your account is suspended. Contact support." };
  if (error instanceof GatewayError || error instanceof NotFound) return { error: error.message };
  return { error: "Something went wrong. Please try again in a moment." };
}

export async function saveProfileAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const data = {
    about: String(formData.get("about") ?? "").trim(),
    facts: String(formData.get("facts") ?? "").trim(),
    avoid: String(formData.get("avoid") ?? "").trim(),
    meetingLink: String(formData.get("meetingLink") ?? "").trim(),
  };
  try {
    await saveProfile(accountId, data);
    const campaigns = await listCampaigns(accountId).catch(() => []);
    for (const c of campaigns) {
      const detail = await getCampaign(accountId, c.id).catch(() => null);
      if (!detail) continue;
      const { customInstructions } = splitInstructions(detail.brief.instructions);
      const composed = composeInstructions(data, customInstructions);
      if (!composed.ok) {
        return { error: `Instructions exceed the 3,000 character limit by ${composed.overBy} characters.` };
      }
      await updateCampaign(accountId, c.id, { emailBrief: composed.text }).catch(() => {});
    }
    revalidatePath("/app/campaigns");
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}

export async function saveTargetingAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const confirmed = formData.get("confirmReaim") === "on";
  const nextOffer = String(formData.get("offer") ?? "").trim();

  try {
    const current = await getCampaign(accountId, campaignId);
    const changed = hasTargetingChanged(current.definition, { offer: nextOffer });
    if (!changed) return { ok: true };
    if (!confirmed) return { error: REAIM_WARNING };
    await updateCampaign(accountId, campaignId, { targeting: nextOffer });
    revalidatePath(`/app/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}

export async function saveScheduleAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const sendDays = formData.getAll("days").map(String);
  try {
    await updateCampaign(accountId, campaignId, { sendDays });
    revalidatePath(`/app/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}

export async function saveSequenceAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const custom = String(formData.get("instructions") ?? "").trim();
  try {
    const profile = await getProfile(accountId);
    const composed = composeInstructions(profile, custom);
    if (!composed.ok) {
      return { error: `Instructions exceed the 3,000 character limit by ${composed.overBy} characters.` };
    }
    await updateCampaign(accountId, campaignId, { emailBrief: composed.text });
    revalidatePath(`/app/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}

export async function saveAutoReplyAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const autoReplyEnabled = formData.get("autoReplyEnabled") === "on";
  const autoReplyDelayMinutes = Number(formData.get("delayMinutes") ?? 0);
  const replyCcEmails = String(formData.get("ccEmails") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  try {
    await updateAutoReply(accountId, campaignId, {
      autoReplyEnabled,
      autoReplyDelayMinutes,
      replyCcEmails,
    });
    revalidatePath(`/app/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}

export async function saveMyCopyAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const mode = String(formData.get("mode") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  try {
    await updateMyCopy(accountId, campaignId, {
      ...(mode && { mode }),
      subject,
      body,
    });
    revalidatePath(`/app/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}

export async function setMyCopySourceAction(_prev: SetupFormState, formData: FormData): Promise<SetupFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const source = formData.get("source") === "project" ? "project" : "campaign";
  try {
    await setMyCopySource(accountId, campaignId, source);
    revalidatePath(`/app/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return mapSetupError(error);
  }
}
