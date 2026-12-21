import "server-only";
import { normalizeDomain } from "./enrich";

export type DiscoveredLead = {
  email?: string;
  firstName?: string;
  lastName?: string;
  jobTitle?: string;
  companyName?: string;
  companyDomain?: string;
  website?: string;
  source: "csv" | "osm" | "tavily" | "serper";
};

/** Parses CSV text (email,first_name,last_name,company_name,job_title) into leads. */
export function parseCsvLeads(rawCsv: string): DiscoveredLead[] {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: DiscoveredLead[] = [];

  for (const line of lines) {
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const email = cols[0]?.toLowerCase();
    if (!email || !email.includes("@")) continue;
    const domain = email.split("@")[1];
    out.push({
      email,
      firstName: cols[1] || undefined,
      lastName: cols[2] || undefined,
      companyName: cols[3] || undefined,
      jobTitle: cols[4] || undefined,
      companyDomain: normalizeDomain(domain ?? "") ?? undefined,
      website: domain ? `https://${domain}` : undefined,
      source: "csv",
    });
  }
  return out;
}

/**
 * Discovers local/industry businesses via OpenStreetMap Overpass API (100% free, no key).
 * `tagFilter` example: `["amenity"="restaurant"]` or `["shop"="shoes"]`.
 */
export async function discoverViaOverpass(input: {
  bbox: [number, number, number, number]; // [south, west, north, east]
  tagKey: string;
  tagValue: string;
  limit?: number;
}): Promise<DiscoveredLead[]> {
  const [south, west, north, east] = input.bbox;
  const limit = Math.min(100, Math.max(1, input.limit ?? 50));
  const query = `[out:json][timeout:15];node["${input.tagKey}"="${input.tagValue}"]["website"](${south},${west},${north},${east});out ${limit};`;
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const data = (await res.json()) as {
    elements?: { tags?: { name?: string; website?: string; email?: string; "contact:email"?: string } }[];
  };
  const leads: DiscoveredLead[] = [];
  for (const el of data.elements ?? []) {
    const website = el.tags?.website;
    const domain = website ? normalizeDomain(website) : null;
    if (!domain) continue;
    leads.push({
      email: (el.tags?.email || el.tags?.["contact:email"])?.toLowerCase(),
      companyName: el.tags?.name,
      companyDomain: domain,
      website: `https://${domain}`,
      source: "osm",
    });
  }
  return leads;
}

/** Discovers B2B companies via Tavily API (1,000 free credits/mo, no card). */
export async function discoverViaTavily(query: string, maxResults = 10): Promise<DiscoveredLead[]> {
  const key = process.env.TAVILY_API_KEY?.trim();
  if (!key) throw new Error("TAVILY_API_KEY is not set");
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: key,
      query,
      max_results: Math.min(20, Math.max(1, maxResults)),
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Tavily HTTP ${res.status}`);
  const data = (await res.json()) as {
    results?: { title?: string; url?: string; content?: string }[];
  };
  const seen = new Set<string>();
  const leads: DiscoveredLead[] = [];
  for (const r of data.results ?? []) {
    const domain = r.url ? normalizeDomain(r.url) : null;
    if (!domain || seen.has(domain)) continue;
    if (/(linkedin\.com|facebook\.com|instagram\.com|youtube\.com|wikipedia\.org|yelp\.com)/i.test(domain)) {
      continue;
    }
    seen.add(domain);
    leads.push({
      companyName: r.title?.split(/[|\-–]/)[0]?.trim() || domain,
      companyDomain: domain,
      website: `https://${domain}`,
      source: "tavily",
    });
  }
  return leads;
}

/** Discovers B2B companies via Serper Google SERP API (2,500 one-time free queries). */
export async function discoverViaSerper(query: string, num = 10): Promise<DiscoveredLead[]> {
  const key = process.env.SERPER_API_KEY?.trim();
  if (!key) throw new Error("SERPER_API_KEY is not set");
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, num: Math.min(20, Math.max(1, num)) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Serper HTTP ${res.status}`);
  const data = (await res.json()) as { organic?: { title?: string; link?: string }[] };
  const seen = new Set<string>();
  const leads: DiscoveredLead[] = [];
  for (const r of data.organic ?? []) {
    const domain = r.link ? normalizeDomain(r.link) : null;
    if (!domain || seen.has(domain)) continue;
    if (/(linkedin\.com|facebook\.com|instagram\.com|youtube\.com|wikipedia\.org)/i.test(domain)) continue;
    seen.add(domain);
    leads.push({
      companyName: r.title?.split(/[|\-–]/)[0]?.trim() || domain,
      companyDomain: domain,
      website: `https://${domain}`,
      source: "serper",
    });
  }
  return leads;
}
