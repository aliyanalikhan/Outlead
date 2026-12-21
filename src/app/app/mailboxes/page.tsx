import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import {
  AddMailboxForm,
  CreateInternalCampaignForm,
  InternalLeadForms,
  TestMailboxButton,
} from "@/components/mailboxes/mailbox-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ensureAccount } from "@/db/ensure-account";
import {
  removeMailboxAction,
  setInternalCampaignStatusAction,
  toggleMailboxAction,
} from "@/server/internal/actions";
import { effectiveDailyCap, listMailboxes, utcDate, warmupDay } from "@/server/internal/mailboxes";
import { listInternalCampaigns } from "@/server/internal/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Mailboxes & Internal Pipeline" };

export default async function MailboxesPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const [mailboxList, campaigns] = await Promise.all([
    listMailboxes(accountId),
    listInternalCampaigns(accountId),
  ]);
  const today = utcDate();
  const activeCount = mailboxList.filter((m) => m.status === "active").length;
  const totalCap = mailboxList
    .filter((m) => m.status === "active")
    .reduce((s, m) => s + effectiveDailyCap(m.dailyCap, m.warmupStartedAt), 0);

  return (
    <>
      <PageTitle>Mailboxes &amp; Internal Outreach</PageTitle>
      <p className="mt-1 text-sm text-muted-foreground">
        {activeCount} active mailbox{activeCount === 1 ? "" : "es"} · Effective daily capacity today:{" "}
        <strong>{totalCap} emails/day</strong> (auto-ramps 5 → 12 → 25/day over 2 weeks).
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Add separate Gmail mailbox</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Use a fresh, separate Google account with 2FA enabled and a 16-character App Password. Do not use
            aliases of your main personal account.
          </p>
          <AddMailboxForm />
        </section>

        <section className="rounded-[12px] border bg-card p-6">
          <h2 className="mb-3 text-base font-semibold">Create internal campaign</h2>
          <CreateInternalCampaignForm />
        </section>
      </div>

      <section className="mt-6 rounded-[12px] border bg-card p-6">
        <h2 className="mb-3 text-base font-semibold">Connected mailboxes ({mailboxList.length})</h2>
        {mailboxList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No mailboxes connected yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {mailboxList.map((m) => {
              const sentToday = m.sentTodayDate === today ? m.sentToday : 0;
              const cap = effectiveDailyCap(m.dailyCap, m.warmupStartedAt);
              const ageDays = warmupDay(m.warmupStartedAt);
              return (
                <li key={m.id} className="flex flex-col gap-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-medium">{m.email}</span>
                      {m.fromEmail && m.fromEmail !== m.email && (
                        <span className="text-xs text-muted-foreground"> → sends as {m.fromEmail}</span>
                      )}{" "}
                      <Badge variant={m.status === "active" ? "default" : "outline"}>{m.status}</Badge>
                      <p className="text-xs text-muted-foreground">
                        Sent today: {sentToday}/{cap} · Warmup day {ageDays} · Max cap {m.dailyCap}/day
                        {m.lastSyncedAt ? ` · Last sync ${m.lastSyncedAt.toLocaleString()}` : ""}
                      </p>
                      {m.lastError && <p className="text-xs text-destructive">{m.lastError}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <TestMailboxButton mailboxId={m.id} />
                      <form action={toggleMailboxAction}>
                        <input type="hidden" name="mailboxId" value={m.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={m.status === "active" ? "paused" : "active"}
                        />
                        <Button type="submit" variant="outline" size="sm">
                          {m.status === "active" ? "Pause" : "Resume"}
                        </Button>
                      </form>
                      <form action={removeMailboxAction}>
                        <input type="hidden" name="mailboxId" value={m.id} />
                        <Button type="submit" variant="ghost" size="sm">
                          Remove
                        </Button>
                      </form>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-[12px] border bg-card p-6">
        <h2 className="mb-3 text-base font-semibold">Internal campaigns ({campaigns.length})</h2>
        {campaigns.length === 0 ? (
          <p className="text-sm text-muted-foreground">No internal campaigns yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {campaigns.map((c) => (
              <li key={c.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-medium">{c.name}</span>{" "}
                    <Badge variant={c.status === "active" ? "default" : "outline"}>{c.status}</Badge>
                    <p className="text-xs text-muted-foreground">
                      {c.counts.total} leads · {c.counts.pending} pending · {c.counts.contacted} contacted ·{" "}
                      {c.counts.replied} replied ({c.counts.hot} hot) · {c.counts.bounced} bounced
                    </p>
                  </div>
                  <form action={setInternalCampaignStatusAction}>
                    <input type="hidden" name="campaignId" value={c.id} />
                    <input
                      type="hidden"
                      name="status"
                      value={c.status === "active" ? "paused" : "active"}
                    />
                    <Button type="submit" variant="outline" size="sm">
                      {c.status === "active" ? "Pause" : "Start sending"}
                    </Button>
                  </form>
                </div>
                <InternalLeadForms campaignId={c.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
