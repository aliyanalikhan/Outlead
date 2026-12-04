import { SubscribeBanner } from "@/components/app-shell/subscribe-banner";
import { FormAlert } from "@/components/auth/auth-ui";
import { AutoRefresh, ProjectForm } from "@/components/outreach/forms";
import { Working } from "@/components/overview/working";

const PREPARING = ["Reading your website", "Finding your market", "Drafting campaigns"];

/** What a feature page shows while there is no ready project. Renders nothing once it is ready. */
export function ProjectState({
  project,
  available,
}: {
  project?: { status: string; domain: string; expleeProjectId: number | null };
  available: number;
}) {
  if (project?.status === "ready") return null;
  if (!project || project.status === "failed") {
    const notice = project && `We couldn't analyse ${project.domain}. Check the address and try again.`;
    if (available > 0) return <ProjectForm notice={notice} />;
    return (
      <>
        <SubscribeBanner />
        <p className="text-sm text-muted-foreground">
          {notice ?? "Once you have credit, enter your company website and Outlead suggests campaigns for it."}
        </p>
      </>
    );
  }
  if (!project.expleeProjectId) {
    return <FormAlert message="We couldn't confirm that your project was created. Please contact support." />;
  }
  return (
    <section aria-labelledby="analysis-title" className="max-w-[560px] rounded-[12px] border bg-card p-6">
      <h2 id="analysis-title" className="text-base font-semibold break-words">
        Analysing {project.domain}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">This usually takes one or two minutes.</p>
      <Working steps={PREPARING} />
      <p className="mt-4 text-xs text-muted-foreground">This page updates by itself.</p>
      <AutoRefresh seconds={20} />
    </section>
  );
}
