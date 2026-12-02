import { FormAlert } from "@/components/auth/auth-ui";
import { AutoRefresh, ProjectForm } from "@/components/outreach/forms";

export function ProjectState({
  status,
  domain,
  hasProviderId,
}: {
  status?: string;
  domain?: string;
  hasProviderId?: boolean;
}) {
  if (!status || status === "failed") {
    return (
      <ProjectForm
        notice={domain ? `We couldn't analyse ${domain}. Check the address and try again.` : undefined}
      />
    );
  }
  if (status !== "ready") {
    return hasProviderId ? (
      <>
        <FormAlert neutral message="Analysing your company. This usually takes one or two minutes." />
        <AutoRefresh seconds={20} />
      </>
    ) : (
      <FormAlert message="We couldn't confirm that your project was created. Please contact support." />
    );
  }
  return null;
}
