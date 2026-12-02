import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { ensureAccount } from "@/db/ensure-account";
import { requireUser } from "@/server/session";
import { getProfile } from "@/server/setup/profile";

export const metadata: Metadata = { title: "Setup" };

export default async function SetupPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const profile = await getProfile(accountId);

  return (
    <>
      <PageTitle>Company profile</PageTitle>
      <div className="mt-6 rounded-[12px] border bg-card p-6 text-sm">
        <p className="text-muted-foreground">
          Your company profile is folded into campaign instructions (up to 3,000 characters).
        </p>
        <dl className="mt-4 flex flex-col gap-3">
          <div>
            <dt className="font-medium">About</dt>
            <dd className="text-muted-foreground">{profile.about || "Not set"}</dd>
          </div>
          <div>
            <dt className="font-medium">Key facts</dt>
            <dd className="text-muted-foreground">{profile.facts || "Not set"}</dd>
          </div>
          <div>
            <dt className="font-medium">Things to avoid</dt>
            <dd className="text-muted-foreground">{profile.avoid || "Not set"}</dd>
          </div>
          <div>
            <dt className="font-medium">Meeting link</dt>
            <dd className="text-muted-foreground">{profile.meetingLink || "Not set"}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}
