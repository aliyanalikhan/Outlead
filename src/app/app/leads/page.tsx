import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { PageTitle } from "@/components/app-shell/page-title";
import { LeadSearch } from "@/components/leads/lead-search";
import { db } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { wallets } from "@/db/schema";
import { requireUser } from "@/server/session";
import SectionPage from "../[section]/page";

export const metadata: Metadata = { title: "Leads" };
// A search can take most of a minute.
export const maxDuration = 60;

export default async function LeadsPage() {
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  const [wallet] = await db.select().from(wallets).where(eq(wallets.accountId, accountId));
  if (wallet.balanceMicros - wallet.heldMicros <= 0) {
    return <SectionPage params={Promise.resolve({ section: "leads" })} />;
  }
  return (
    <>
      <PageTitle>Leads</PageTitle>
      <LeadSearch />
    </>
  );
}
