"use server";

import { revalidatePath } from "next/cache";
import { ensureAccount } from "@/db/ensure-account";
import { AccountSuspended } from "@/server/billing/rebalance";
import { sendReply, updateLead } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export type InboxFormState = { error?: string; ok?: boolean };

export async function sendReplyAction(_prev: InboxFormState, formData: FormData): Promise<InboxFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const personId = String(formData.get("personId") ?? "");
  const body = String(formData.get("body") ?? "");
  try {
    await sendReply(accountId, campaignId, personId, body);
    revalidatePath(`/app/inbox/${campaignId}/${personId}`);
    revalidatePath("/app/inbox");
    return { ok: true };
  } catch (error) {
    if (error instanceof AccountSuspended) return { error: "Your account is suspended. Contact support." };
    if (error instanceof GatewayError || error instanceof NotFound) return { error: error.message };
    return { error: "Something went wrong. Please try again in a moment." };
  }
}

export async function updateLeadAction(_prev: InboxFormState, formData: FormData): Promise<InboxFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const campaignId = Number(formData.get("campaignId"));
  const personId = String(formData.get("personId") ?? "");
  const status = String(formData.get("status") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  try {
    await updateLead(accountId, campaignId, personId, {
      ...(status && { status }),
      note,
    });
    revalidatePath(`/app/inbox/${campaignId}/${personId}`);
    return { ok: true };
  } catch (error) {
    if (error instanceof GatewayError || error instanceof NotFound) return { error: error.message };
    return { error: "Something went wrong. Please try again in a moment." };
  }
}
