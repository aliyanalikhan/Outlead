import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { AutoReplyForm } from "@/components/setup/auto-reply-form";
import { LOAD_FAILED, orNull, SetupFallback } from "@/components/setup/fallback";
import { ensureAccount } from "@/db/ensure-account";
import { getAutoReply } from "@/server/gateway";
import { isInternalProvider } from "@/server/internal/config";
import { requireUser } from "@/server/session";
import { loadFeatureContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Auto-replies" };
export const maxDuration = 60;

export default async function AutoRepliesPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  if (isInternalProvider()) {
    return (
      <>
        <PageTitle>Auto-replies</PageTitle>
        <p className="-mt-4 mb-6 text-sm text-muted-foreground">
          Reply handling is active across all your campaigns.
        </p>
        <section aria-label="Reply handling" className="flex max-w-[600px] flex-col gap-3 rounded-[12px] border bg-card p-6 text-sm">
          <p>
            <strong>Automatic reply detection:</strong> Incoming replies are checked every 10 minutes, automatically
            stop follow-ups, and appear in your Inbox.
          </p>
          <p>
            <strong>AI classification:</strong> Every reply is tagged automatically as <code>hot</code>,{" "}
            <code>warm</code>, <code>not_interested</code>, <code>ooo</code>, or <code>unsubscribe</code>.
          </p>
          <p>
            <strong>Bounces &amp; unsubscribes:</strong> Automatically suppressed so your sending accounts never email
            them again.
          </p>
          <p className="text-xs text-muted-foreground">
            Manual reply mode is enabled so you stay in full control of every hot lead conversation.
          </p>
        </section>
      </>
    );
  }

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
