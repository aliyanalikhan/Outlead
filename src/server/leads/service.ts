import "server-only";
import { customerMicros, priceOf, withCharge } from "@/server/billing/charge";
import { explee, ProviderError } from "@/server/explee/client";
import { guardProvider } from "@/server/gateway/limits";

export const PAGE_SIZE = 25;

export type Lead = {
  first_name: string | null;
  last_name: string | null;
  title: string | null;
  company_name: string | null;
  company_domain: string | null;
};

/** The provider's own charge decides the cost; a missing figure is treated as unclear. */
function creditsCharged(meta: { credits_charged?: number } | undefined) {
  const credits = meta?.credits_charged;
  if (typeof credits !== "number" || credits < 0) {
    throw new ProviderError("response has no charge figure", true);
  }
  return credits;
}

export async function searchPeople(
  accountId: string,
  query: { jobTitle: string; country?: string; company: string },
) {
  await guardProvider(accountId);
  const price = await priceOf("people_search");
  const hold = PAGE_SIZE * price.customerUnitPriceMicros;
  return withCharge(accountId, "people_search", hold, async () => {
    const response = await explee<{ people: Lead[]; meta: { credits_charged: number } }>("/search/people", {
      people_filters: { job_titles: [query.jobTitle], ...(query.country && { geo: [query.country] }) },
      company_filters: { definition: query.company },
      page: 1,
      page_size: PAGE_SIZE,
    });
    const credits = creditsCharged(response.meta);
    const costMicros = customerMicros(credits, price.markupBps);
    const providerMicros = Math.round(credits * 10000);
    // Only the fields shown on screen leave the server.
    const result: Lead[] = response.people.map((p) => ({
      first_name: p.first_name,
      last_name: p.last_name,
      title: p.title,
      company_name: p.company_name,
      company_domain: p.company_domain,
    }));
    return { result, costMicros, providerMicros };
  });
}

export async function findEmail(
  accountId: string,
  person: { first_name: string; last_name: string; company_domain: string },
) {
  await guardProvider(accountId);
  const price = await priceOf("email_lookup_basic");
  return withCharge(accountId, "email_lookup_basic", price.customerUnitPriceMicros, async () => {
    const response = await explee<{ email: string | null; meta: { credits_charged: number } }>(
      "/enrich/email",
      { ...person, preset: "basic" },
    );
    const credits = creditsCharged(response.meta);
    const costMicros = customerMicros(credits, price.markupBps);
    const providerMicros = Math.round(credits * 10000);
    return { result: response.email, costMicros, providerMicros };
  });
}
