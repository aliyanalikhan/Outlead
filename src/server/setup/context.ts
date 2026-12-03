import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { wallets } from "@/db/schema";
import { Busy } from "@/server/billing/charge";
import { listCampaigns } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import { projectFor } from "@/server/outreach/service";
import { pickCampaign } from "./pick-campaign";

/**
 * Where a signed-in feature page stands. No provider call is made before the credit and project checks.
 */
export async function loadFeatureContext(accountId: string) {
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const available = Math.max(0, (wallet?.balanceMicros ?? 0) - (wallet?.heldMicros ?? 0));
  const project = await projectFor(accountId);
  if (!project && available <= 0) return { state: "locked" as const };
  if (!project || project.status !== "ready") return { state: "project" as const, project, available };
  return { state: "ready" as const, project, available };
}

/** loadFeatureContext plus the campaign switcher of the setup, inbox and sent pages. */
export async function loadSetupContext(accountId: string, requested: string | undefined) {
  const context = await loadFeatureContext(accountId);
  if (context.state !== "ready") return context;
  try {
    const campaigns = (await listCampaigns(accountId)).filter((c) => c.status !== "archived");
    return { ...context, campaigns, selected: pickCampaign(campaigns, requested) };
  } catch (error) {
    if (error instanceof Busy || error instanceof GatewayError) return { state: "busy" as const };
    throw error;
  }
}
