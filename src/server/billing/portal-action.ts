"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/server/session";
import { billingFor } from "./access";
import { paddleServer } from "./paddle";

/** Takes no input: the customer comes from the session alone. */
export async function openBillingPortal() {
  const billing = await billingFor(await requireUser());
  if (!billing) redirect("/app/billing");
  let url: string;
  try {
    const session = await paddleServer().customerPortalSessions.create(
      billing.customerId,
      billing.subscriptionIds,
    );
    url = session.urls.general.overview;
  } catch (error) {
    console.error("Portal session failed:", error instanceof Error ? error.message : error);
    redirect("/app/billing?portal=error");
  }
  redirect(url);
}
