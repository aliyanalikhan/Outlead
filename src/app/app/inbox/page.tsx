import type { Metadata } from "next";
import Link from "next/link";
import { LockedSection } from "@/components/app-shell/locked-section";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { ContactList } from "@/components/inbox/contact-list";
import { AutoRefresh } from "@/components/outreach/forms";
import { ProjectState } from "@/components/overview/project-state";
import { CampaignPicker } from "@/components/setup/campaign-picker";
import { Pager } from "@/components/ui/pager";
import { ensureAccount } from "@/db/ensure-account";
import { Busy } from "@/server/billing/charge";
import { listInbox } from "@/server/gateway";
import { GatewayError, NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";
import { loadSetupContext } from "@/server/setup/context";

export const metadata: Metadata = { title: "Inbox" };

const TABS = [
  { key: "need_reply", label: "Needs reply" },
  { key: "replied", label: "Replied" },
  { key: "sent", label: "Sent" },
] as const;
const LIMIT = 50;

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; offset?: string; campaign?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const context = await loadSetupContext(accountId, sp.campaign);
  if (context.state === "locked") return <LockedSection slug="inbox" />;
  if (context.state === "project") {
    return (
      <>
        <PageTitle>Inbox</PageTitle>
        <ProjectState project={context.project} available={context.available} />
      </>
    );
  }

  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "need_reply";
  const offset = /^\d{1,7}$/.test(sp.offset ?? "") ? Number(sp.offset) : 0;
  // Without a campaign in the address the inbox shows all of them.
  const campaignId = context.state === "ready" && sp.campaign ? (context.selected ?? undefined) : undefined;
  const result =
    context.state === "ready"
      ? await listInbox(accountId, campaignId, { tab, limit: LIMIT, offset }).catch((error) => {
          if (error instanceof Busy || error instanceof GatewayError || error instanceof NotFound) return null;
          throw error;
        })
      : null;
  const href = (next: { tab?: string; offset?: number }) =>
    `/app/inbox?tab=${next.tab ?? tab}&offset=${next.offset ?? 0}${campaignId ? `&campaign=${campaignId}` : ""}`;

  return (
    <>
      <AutoRefresh seconds={60} />
      <PageTitle>Inbox</PageTitle>
      {context.state === "ready" && (
        <CampaignPicker
          campaigns={context.campaigns}
          selected={campaignId ?? null}
          basePath="/app/inbox"
          allLabel="All campaigns"
        />
      )}
      <nav aria-label="Inbox tabs" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href({ tab: t.key })}
            aria-current={t.key === tab ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${t.key === tab ? "bg-primary text-primary-foreground" : "bg-card"}`}
          >
            {t.label}
            {t.key === tab && result && <span className="ml-1 font-mono">{result.total}</span>}
          </Link>
        ))}
        <Link href="/app/hot-leads" className={`ml-auto ${LINK}`}>
          Hot leads
        </Link>
      </nav>
      <div className="rounded-[12px] border bg-card p-6">
        {result ? (
          <ContactList contacts={result.contacts} />
        ) : (
          <FormAlert message="We couldn't load your inbox. Please refresh in a moment." />
        )}
      </div>
      {result && <Pager offset={offset} limit={LIMIT} hasMore={result.hasMore} href={(o) => href({ offset: o })} />}
    </>
  );
}
