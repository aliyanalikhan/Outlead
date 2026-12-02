"use server";

import { revalidatePath } from "next/cache";
import { ensureAccount } from "@/db/ensure-account";
import { AccountSuspended } from "@/server/billing/rebalance";
import { addToSuppressionList } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export type SuppressionFormState = { error?: string; ok?: boolean };

export async function addSuppressionAction(
  _prev: SuppressionFormState,
  formData: FormData,
): Promise<SuppressionFormState> {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const kind = formData.get("kind") === "companies" ? "companies" : "people";
  const name = String(formData.get("name") ?? "").trim();
  const raw = String(formData.get("entries") ?? "").trim();
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { error: "Enter at least one email or domain." };

  const entries = kind === "companies" ? lines : lines.map((email) => ({ email }));
  try {
    await addToSuppressionList(accountId, kind, name, entries);
    revalidatePath("/app/suppression");
    return { ok: true };
  } catch (error) {
    if (error instanceof AccountSuspended) return { error: "Your account is suspended. Contact support." };
    if (error instanceof GatewayError || error instanceof NotFound) return { error: error.message };
    return { error: "Something went wrong. Please try again in a moment." };
  }
}
