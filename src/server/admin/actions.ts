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
  // A cap against typos such as an extra zero.
  if (!(Math.abs(dollars) <= 10_000)) return { error: "Enter an amount up to $10,000." };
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
  const percent = String(formData.get("percent") ?? "").trim();
  // Number("") is 0, which would silently remove the markup.
  if (!percent) return { error: "Enter a markup percentage." };
  try {
    await updateMarkup(action, Math.round(Number(percent) * 100));
    revalidatePath("/app/admin");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed." };
  }
}
