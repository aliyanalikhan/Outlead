import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { AutoReplyForm } from "@/components/setup/auto-reply-form";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { ensureAccount } from "@/db/ensure-account";
import { getAutoReply } from "@/server/gateway";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Auto-replies" };
export const maxDuration = 60;

export default async function AutoRepliesPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadFeatureContext(accountId);
  if (context.state !== "ready") {
    return <SetupFallback context={context} slug="setup-auto-replies" title="Auto-replies" />;
  }
  const settings = await orNull(getAutoReply(accountId));

  return (
    <>
      <PageTitle>Auto-replies</PageTitle>
      <p className="-mt-4 mb-6 text-sm text-muted-foreground">These settings apply to all your campaigns.</p>
      {settings ? (
        <section aria-label="Reply settings" className="max-w-[560px] rounded-[12px] border bg-card p-6">
          <AutoReplyForm {...settings} />
        </section>
      ) : (
        <FormAlert message={LOAD_FAILED} />
      )}
    </>
  );
}
