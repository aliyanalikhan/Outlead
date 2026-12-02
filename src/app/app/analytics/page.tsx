import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app-shell/page-title";
import { LINK } from "@/components/auth/auth-ui";
import { ensureAccount } from "@/db/ensure-account";
import { getCustomerAnalytics } from "@/server/analytics/service";
import type { AnalyticsWindow } from "@/server/gateway";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Analytics" };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (micros: number) => usd.format(micros / 1_000_000);
const WINDOWS: { key: AnalyticsWindow; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "all", label: "All time" },
];

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ window?: string }>;
}) {
  const sp = await searchParams;
  const window: AnalyticsWindow =
    sp.window === "today" || sp.window === "7d" || sp.window === "30d" || sp.window === "all"
      ? sp.window
      : "7d";

  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const data = await getCustomerAnalytics(accountId, window);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Analytics</PageTitle>
        <nav className="flex gap-3 text-sm">
          {WINDOWS.map((w) => (
            <Link
              key={w.key}
              href={`/app/analytics?window=${w.key}`}
              className={w.key === window ? "font-semibold underline" : LINK}
            >
              {w.label}
            </Link>
          ))}
        </nav>
      </div>

      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Emails sent", String(data.emailsSent)],
          ["Replies", String(data.replies)],
          ["Reply rate", `${data.replyRate.toFixed(1)}%`],
          ["Hot leads", String(data.hotLeads)],
          ["Spend", money(data.outreachSpendMicros + data.dataSpendMicros)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[12px] border bg-card p-5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-6 rounded-[12px] border bg-card p-6">
        <h2 className="mb-3 text-base font-semibold">By campaign</h2>
        {data.campaigns.length === 0 ? (
          <p className="text-sm text-muted-foreground">No campaign data for this period.</p>
        ) : (
          <ul className="divide-y text-sm">
            {data.campaigns.map((c) => (
              <li key={c.campaignId} className="py-3">
                <div className="flex items-center justify-between">
                  <Link href={`/app/campaigns/${c.campaignId}`} className={`font-medium ${LINK}`}>
                    {c.name}
                  </Link>
                  <span className="text-muted-foreground">
                    {c.emailsSent} sent · {c.replies} replies · {c.hotLeads} hot
                  </span>
                </div>
                {c.variants.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    {c.variants.map((v) => (
                      <span key={v.variant}>
                        Variant {v.variant}: {v.emailsSent} sent, {v.replies} replies
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
