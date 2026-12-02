import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { AutoManageForm, AutoRefresh, BudgetForm, ProjectForm } from "@/components/outreach/forms";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { accounts, wallets } from "@/db/schema";
import { Busy } from "@/server/billing/charge";
import { HOLD_DAYS } from "@/server/billing/rebalance";
import { guardProvider } from "@/server/gateway/limits";
import { runJobsSoon } from "@/server/jobs/run";
import { hit } from "@/server/rate-limit";
import {
  dailyPriceMicros,
  listCampaigns,
  projectFor,
  syncOutreach,
} from "@/server/outreach/service";
import { requireUser } from "@/server/session";
import SectionPage from "../[section]/page";

export const metadata: Metadata = { title: "Campaigns" };
export const maxDuration = 60;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (micros: number) => usd.format(micros / 1_000_000);
const STATUS: Record<string, string> = {
  discovery: "Finding leads",
  review: "Ready for review",
  outreach: "Sending",
  listening: "Not sending",
  error: "Error",
};
const CARD = "rounded-[12px] border bg-card p-6";

export default async function CampaignsPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  // Visiting also charges new spend, at most once a minute per account and 4 times globally.
  if ((await hit(`outreach-sync:${accountId}`, 1, 60)) && (await hit("usage-read:visits", 4, 60))) {
    const allowed = await guardProvider(accountId).then(
      () => true,
      (e) => {
        if (e instanceof Busy) return false;
        throw e;
      },
    );
    if (allowed) {
      await syncOutreach(accountId).catch((error) => console.error("Outreach sync failed:", error.message));
      runJobsSoon();
    }
  }
  const project = await projectFor(accountId);
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  const [account] = await db
    .select({ status: accounts.status })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  const available = wallet.balanceMicros - wallet.heldMicros;

  if (!project || project.status === "failed") {
    if (available <= 0) return <SectionPage params={Promise.resolve({ section: "campaigns" })} />;
    return (
      <>
        <PageTitle>Campaigns</PageTitle>
        <ProjectForm
          notice={project && `We couldn't analyse ${project.domain}. Check the address and try again.`}
        />
      </>
    );
  }

  if (project.status !== "ready") {
    return (
      <>
        <PageTitle>{project.domain}</PageTitle>
        {project.expleeProjectId ? (
          <>
            <FormAlert neutral message="Analysing your company. This usually takes one or two minutes." />
            <AutoRefresh seconds={20} />
          </>
        ) : (
          <FormAlert message="We couldn't confirm that your project was created. Please contact support." />
        )}
      </>
    );
  }

  const { busy: campaignsBusy, list: campaigns } = await guardProvider(accountId)
    .then(async () => ({ busy: false, list: await listCampaigns(project) }))
    .catch((error) => {
      if (error instanceof Busy) return { busy: true, list: null };
      console.error("Campaign list failed:", error.message);
      return { busy: false, list: null };
    });
  const daily = await dailyPriceMicros(project.dailyBudgetUsd);
  const chosen = await dailyPriceMicros(project.chosenBudgetUsd);

  return (
    <>
      <PageTitle>{project.domain}</PageTitle>
      <div className="flex flex-col gap-6">
        <section aria-labelledby="budget-title" className={`flex flex-col gap-4 ${CARD}`}>
          <h2 id="budget-title" className="text-base font-semibold">
            Email budget
          </h2>
          {account?.status === "active" && daily < chosen && (
            <FormAlert
              message={
                daily === 0
                  ? "Sending stopped because your credit no longer covers a daily budget. It resumes automatically after a top-up."
                  : `Your credit covers ${money(daily)} a day, less than the ${money(chosen)} you chose. Your budget goes back up automatically after a top-up.`
              }
            />
          )}
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Per day, up to", money(daily)],
              ["Your daily budget", money(chosen)],
              ["Available credit", money(available)],
              ["Reserved for campaigns", money(project.holdMicros)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-2xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">
            We reserve {HOLD_DAYS} days of budget from your credit and charge only for emails sent. The amount
            you enter is rounded down to the nearest step we can send. If your credit covers less, we lower the
            daily amount and raise it again after a top-up.{" "}
            <Link href="/app/billing" className={LINK}>
              Top up
            </Link>
          </p>
          <div className="max-w-[320px]">
            {/* Rounded up, so saving the shown value keeps the same budget. */}
            <BudgetForm current={Math.ceil(chosen / 1_000_000)} />
          </div>
          <div className="border-t pt-4">
            <AutoManageForm enabled={project.autoManage} />
          </div>
        </section>

        <section aria-labelledby="campaigns-title" className={CARD}>
          <h2 id="campaigns-title" className="mb-4 text-base font-semibold">
            Campaigns
          </h2>
          {campaignsBusy && <FormAlert message="We're busy right now. Please refresh in a moment." />}
          {!campaigns ? (
            <FormAlert message="We couldn't load your campaigns. Please refresh in a moment." />
          ) : campaigns.length === 0 ? (
            <p className="text-sm text-muted-foreground">No campaigns yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Name</th>
                    <th className="py-2 pr-4 font-medium">State</th>
                    <th className="py-2 text-right font-medium">Daily cap</th>
                  </tr>
                </thead>
                <tbody className="divide-y border-t">
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4 font-medium">
                        <Link href={`/app/campaigns/${c.id}`} className={LINK}>
                          {c.name}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={c.status === "outreach" ? "default" : "secondary"}>
                          {STATUS[c.status] ?? "Not sending"}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        {c.dailyCapMicros === null ? "—" : money(c.dailyCapMicros)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
