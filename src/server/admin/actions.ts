"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "./auth";
import { adjustCustomerCredit, setAccountStatus, updateMarkup } from "./service";

export type AdminFormState = { error?: string; ok?: boolean };

export async function adjustCreditAction(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const owner = await requireOwner();
  const accountId = String(formData.get("accountId") ?? "");
  const dollars = Number(formData.get("dollars") ?? 0);
  const reason = String(formData.get("reason") ?? "");
  try {
    await adjustCustomerCredit(accountId, Math.round(dollars * 1_000_000), reason, owner.email);
    revalidatePath("/app/admin");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed." };
  }
}

export async function toggleAccountStatusAction(formData: FormData) {
  await requireOwner();
  const accountId = String(formData.get("accountId") ?? "");
  const next = formData.get("status") === "suspended" ? "suspended" : "active";
  await setAccountStatus(accountId, next);
  revalidatePath("/app/admin");
}

export async function updateMarkupAction(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  await requireOwner();
  const action = String(formData.get("action") ?? "");
  const markupBps = Number(formData.get("markupBps") ?? 0);
  const unitCostMicros = Number(formData.get("unitCostMicros") ?? 0);
  try {
    await updateMarkup(action, markupBps, unitCostMicros);
    revalidatePath("/app/admin");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed." };
  }
}
