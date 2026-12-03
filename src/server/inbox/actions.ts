"use server";

import { revalidatePath } from "next/cache";
import { ensureAccount } from "@/db/ensure-account";
import { Busy } from "@/server/billing/charge";
import { AccountSuspended } from "@/server/billing/rebalance";
import { sendReply, updateLead } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { type FormState, runAction } from "@/server/outreach/run";
import { requireUser } from "@/server/session";

export type InboxFormState = FormState;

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
    if (error instanceof Busy) return { error: "We're busy right now. Please try again in a moment." };
    if (error instanceof GatewayError || error instanceof NotFound) return { error: error.message };
    return { error: "Something went wrong. Please try again in a moment." };
  }
}

export async function updateLeadAction(_prev: InboxFormState, formData: FormData): Promise<InboxFormState> {
  const campaignId = Number(formData.get("campaignId"));
  const personId = String(formData.get("personId") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").replace(/\r\n/g, "\n").trim();
  return runAction(
    "",
    (accountId) => updateLead(accountId, campaignId, personId, { ...(status && { status }), note }),
    [`/app/inbox/${campaignId}/${personId}`, "/app/inbox"],
  );
}
