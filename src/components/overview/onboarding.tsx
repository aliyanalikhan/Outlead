import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { CompanyForm } from "@/components/setup/company-form";
import { orNull } from "@/components/setup/fallback";
import { getCampaign } from "@/server/gateway";
import { suggestProfile } from "@/server/setup/instructions";

const SHOWN = 5;
const CARD = "rounded-[10px] border bg-card px-[18px] py-4";
const FOUND = [
  ["offer", "What you offer"],
  ["customerProblem", "Customer problem"],
  ["targetRole", "Who we'd email"],
  ["targetGeography", "Where"],
] as const;

/** Shown until the customer saves a company profile: what the analysis found, to check and correct. */
export async function Onboarding({ accountId, campaignIds }: { accountId: string; campaignIds: number[] }) {
  const found = (
    await Promise.all(campaignIds.slice(0, SHOWN).map((id) => orNull(getCampaign(accountId, id))))
  ).filter((c) => c !== null);
  if (found.length === 0) return null;
  return (
    <>
      <section aria-labelledby="found-title" className={CARD}>
        <h2 id="found-title" className="font-semibold">
          1. Check who we found for you
        </h2>
        <p className="mt-1 text-muted-foreground">
          The analysis suggested these campaigns. It can be wrong, so correct the targeting before you search for leads.
        </p>
        <ul className="mt-3 divide-y border-t">
          {found.map((c) => (
            <li key={c.id} className="py-4">
              <h3 className="font-medium break-words">{c.name}</h3>
              <dl className="mt-2 grid gap-x-5 gap-y-1 sm:grid-cols-[150px_minmax(0,1fr)]">
                {FOUND.map(([key, label]) => (
                  <div key={key} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words">{c.definition[key] ?? "Not found"}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2">
                <Link href={`/app/setup/targeting?campaign=${c.id}`} className={LINK}>
                  Edit targeting for {c.name} →
                </Link>
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="about-title" className={CARD}>
        <h2 id="about-title" className="font-semibold">
          2. Tell us about your business
        </h2>
        <p className="mt-1 mb-4 text-muted-foreground">
          We filled in what we could from your website. Correct it, add the rest and save. Your emails are written from
          this.
        </p>
        <div className="max-w-[720px]">
          <CompanyForm campaignId={null} profile={suggestProfile(found[0].definition)} ownChars={0} />
        </div>
      </section>
    </>
  );
}
