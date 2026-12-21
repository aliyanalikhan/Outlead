import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { InternalCampaignWizard } from "@/components/campaigns/internal-wizard";
import { NewCampaignForm } from "@/components/outreach/forms";
import { ensureAccount } from "@/db/ensure-account";
import { isInternalProvider } from "@/server/internal/config";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "New campaign" };
export const maxDuration = 120;

export default async function NewCampaignPage() {
  const user = await requireUser();
  if (isInternalProvider()) {
    return (
      <>
        <PageTitle>New campaign</PageTitle>
        <p className="-mt-4 mb-6 max-w-[600px] text-sm text-muted-foreground">
          Enter your website or business details. We&apos;ll suggest tailored campaigns, discover and verify matching
          leads, and ask for your confirmation before anything is sent.
        </p>
        <InternalCampaignWizard />
      </>
    );
  }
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
