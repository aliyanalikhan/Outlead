import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { SubscribeBanner } from "@/components/app-shell/subscribe-banner";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const rows = [
    ["Name", user.name],
    ["Company", user.company],
    ["Email", user.email],
  ];
  return (
    <>
      <PageTitle>Settings</PageTitle>
      <SubscribeBanner />
      <div className="rounded-[12px] border bg-card p-6">
        <h2 className="mb-4 text-base font-semibold">Account</h2>
        <dl className="flex flex-col gap-4">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
              <dd className="text-base break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Editing your profile is coming soon.</p>
    </>
  );
}
