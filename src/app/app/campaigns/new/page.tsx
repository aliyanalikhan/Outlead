import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { NewCampaignForm } from "@/components/outreach/forms";
import { ensureAccount } from "@/db/ensure-account";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "New campaign" };
export const maxDuration = 60;

export default async function NewCampaignPage() {
  const user = await requireUser();
  const context = await loadFeatureContext(await ensureAccount(user.id));
  // The campaigns page explains what is missing.
  if (context.state === "locked" || context.state === "project") redirect("/app/campaigns");
  return (
    <>
      <PageTitle>New campaign</PageTitle>
      <p className="-mt-4 mb-6 max-w-[560px] text-sm text-muted-foreground">
        Creating a campaign is free and sends nothing. Next you search for leads, then review and approve it.
      </p>
      <NewCampaignForm />
    </>
  );
}
