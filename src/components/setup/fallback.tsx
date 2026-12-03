import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert } from "@/components/auth/auth-ui";
import { ProjectState } from "@/components/overview/project-state";
import { Busy } from "@/server/billing/charge";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import type { loadSetupContext } from "@/server/setup/context";

type NotReady = Exclude<Awaited<ReturnType<typeof loadSetupContext>>, { state: "ready" }>;

export const LOAD_FAILED = "We couldn't load this just now. Please refresh in a moment.";

/** What a setup page shows until the account has a ready project and its campaigns. */
export function SetupFallback({ context, slug, title }: { context: NotReady; slug: string; title: string }) {
  if (context.state === "locked") return <LockedSection slug={slug} />;
  return (
    <>
      <PageTitle>{title}</PageTitle>
      {context.state === "project" ? (
        <ProjectState project={context.project} available={context.available} />
      ) : (
        <FormAlert message={LOAD_FAILED} />
      )}
    </>
  );
}

/** A failed provider read shows a note instead of breaking the page. */
export const orNull = <T,>(read: Promise<T>) =>
  read.catch((error) => {
    if (error instanceof Busy || error instanceof GatewayError || error instanceof NotFound) return null;
    throw error;
  });
