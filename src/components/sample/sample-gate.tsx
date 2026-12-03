"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { UserMenu } from "@/components/app-shell/user-menu";
import { ExactSample } from "./sample-exact";

// The pages the design covers, and the view of the sample each one opens on.
const VIEWS: Record<string, object> = {
  "/app": { view: "overview" },
  "/app/campaigns": { view: "campaign" },
  "/app/inbox": { view: "conv", box: "inbox" },
  "/app/sent": { view: "conv", box: "sent" },
  "/app/setup/company": { view: "settings", page: "docs" },
  "/app/setup/targeting": { view: "settings", page: "targeting" },
  "/app/setup/schedule": { view: "settings", page: "schedule" },
  "/app/setup/auto-replies": { view: "settings", page: "auto" },
};

/** Shows the design with sample data until there is a project of one's own. `/app/sample` always shows it. */
export function SampleGate({
  enabled,
  name,
  email,
  creditLabel,
  children,
}: {
  enabled: boolean;
  name: string;
  email: string;
  creditLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // `?real=1` (the New campaign button) opens the working page behind the sample.
  const real = useSearchParams().has("real");
  const initial = pathname === "/app/sample" ? VIEWS["/app"] : enabled && !real ? VIEWS[pathname] : undefined;
  if (!initial) return children;
  return (
    // Keyed, so following a link to another page opens that page's view.
    <ExactSample key={pathname} initial={initial} credit={creditLabel} userMenu={<UserMenu name={name} email={email} />} />
  );
}
