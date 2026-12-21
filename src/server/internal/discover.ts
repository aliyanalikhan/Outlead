import "server-only";
import { isOneAddress, normalizeDomain } from "./enrich";

export type DiscoveredLead = {
  email?: string;
  firstName?: string;
  lastName?: string;
  jobTitle?: string;
  companyName?: string;
  companyDomain?: string;
  website?: string;
  source: "csv" | "osm" | "tavily" | "serper" | "apify";
};

const LISTICLE_RE = /^(?:the\s+)?(?:\d+\s+)?(?:top|best|biggest|leading)\s+\d*\b|\b(?:review|guide|comparison|list of)\b/i;

/** Turns a domain like `startmotionmedia.com` into `Startmotionmedia`. */
export function brandFromDomain(domain: string): string {
  const base = normalizeDomain(domain)?.split(".")[0] ?? domain;
  const cleaned = base.replace(/[-_]+/g, " ").trim();
  if (!cleaned) return domain;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/** Cleans webpage titles so blog listicles fall back to the domain brand name. */
export function cleanBrandName(title: string | undefined, domain: string): string {
  const firstPart = title?.split(/[|\-–—:]/)[0]?.trim() ?? "";
  if (!firstPart || firstPart.length > 40 || LISTICLE_RE.test(firstPart) || /\b\d{4}\b/.test(firstPart)) {
    return brandFromDomain(domain);
  }
  return firstPart;
}

/** Full RFC 4180 CSV parser supporting UTF-8 BOM, escaped quotes, and quoted multi-line fields. */
function parseCsvRows(rawCsv: string): string[][] {
  const input = rawCsv.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell.trim());
      cell = "";
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

/**
 * Parses CSV text (header-aware or positional `email,first,last,company,title`) into leads.
 * Handles UTF-8 BOM, quoted multi-line descriptions, and 10,000+ rows cleanly.
 */
export function parseCsvLeads(rawCsv: string): DiscoveredLead[] {
  const rows = parseCsvRows(rawCsv);
  if (rows.length === 0) return [];

  const firstCols = rows[0].map((c) => c.toLowerCase());
  const hasHeader = firstCols.some((c) =>
    /^(email|e-mail|work_email|contact_email|personal_email|company|company_name|first_name|city)$/.test(c),
  );

  const exactIdx = (names: string[]) => firstCols.findIndex((c) => names.includes(c));
  const emailIdx = hasHeader
    ? (() => {
        const i = exactIdx(["email", "work_email", "contact_email", "e-mail"]);
        return i >= 0 ? i : firstCols.findIndex((c) => /email/.test(c) && !/status|verified|type/.test(c));
      })()
    : 0;
  const personalEmailIdx = hasHeader ? exactIdx(["personal_email"]) : -1;
  const firstIdx = hasHeader ? exactIdx(["first_name", "firstname", "first", "fname"]) : 1;
  const lastIdx = hasHeader ? exactIdx(["last_name", "lastname", "last", "lname"]) : 2;
  const companyIdx = hasHeader ? exactIdx(["company_name", "company", "organization", "business", "title"]) : 3;
  const titleIdx = hasHeader ? exactIdx(["job_title", "role", "position"]) : 4;
  const webIdx = hasHeader ? exactIdx(["company_website", "website", "url", "company_domain", "domain"]) : -1;

  const out: DiscoveredLead[] = [];
  const startRow = hasHeader ? 1 : 0;

  for (let i = startRow; i < rows.length; i++) {
    const cols = rows[i];
    const primaryEmail = (emailIdx >= 0 ? cols[emailIdx] : "")?.toLowerCase().trim() ?? "";
    const fallbackEmail = (personalEmailIdx >= 0 ? cols[personalEmailIdx] : "")?.toLowerCase().trim() ?? "";
    const email = isOneAddress(primaryEmail) ? primaryEmail : fallbackEmail;
    if (!isOneAddress(email)) continue;
    const rawDomain = (webIdx >= 0 && cols[webIdx]) || email.split("@")[1] || "";
    const domain = normalizeDomain(rawDomain) ?? normalizeDomain(email.split("@")[1] ?? "") ?? undefined;
    const rawCompany = companyIdx >= 0 ? cols[companyIdx] : undefined;
    out.push({
      email,
      firstName: firstIdx >= 0 ? cols[firstIdx] || undefined : undefined,
      lastName: lastIdx >= 0 ? cols[lastIdx] || undefined : undefined,
      companyName: rawCompany || (domain ? brandFromDomain(domain) : undefined),
      jobTitle: titleIdx >= 0 ? cols[titleIdx] || undefined : undefined,
      companyDomain: domain,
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
      companyName: cleanBrandName(r.title, domain),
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
      companyName: cleanBrandName(r.title, domain),
      companyDomain: domain,
      website: `https://${domain}`,
      source: "serper",
    });
  }
  return leads;
}

/** Pulls leads from an external dataset (Apify dataset items JSON). */
export async function discoverViaApifyDataset(datasetId: string, limit = 5000): Promise<DiscoveredLead[]> {
  const token = process.env.APIFY_API_TOKEN?.trim();
  if (!token) throw new Error("External dataset import is not configured yet.");
  const cleanId = datasetId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanId) throw new Error("Enter a valid dataset ID.");
  const max = Math.min(10_000, Math.max(1, limit));
  const res = await fetch(
    `https://api.apify.com/v2/datasets/${encodeURIComponent(cleanId)}/items?clean=true&limit=${max}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(25_000),
    },
  );
  if (!res.ok) throw new Error("Could not load that dataset. Check the ID and try again.");
  const items = (await res.json()) as Record<string, unknown>[];
  if (!Array.isArray(items)) return [];

  const leads: DiscoveredLead[] = [];
  for (const item of items) {
    const emailRaw =
      (typeof item.email === "string" && item.email) ||
      (typeof item.contactEmail === "string" && item.contactEmail) ||
      (Array.isArray(item.emails) && typeof item.emails[0] === "string" && item.emails[0]) ||
      "";
    const email = emailRaw.trim().toLowerCase();
    const rawSite =
      (typeof item.website === "string" && item.website) ||
      (typeof item.url === "string" && item.url) ||
      (typeof item.domain === "string" && item.domain) ||
      "";
    const domain = normalizeDomain(rawSite || (email.includes("@") ? email.split("@")[1] : "")) ?? undefined;
    if (!email && !domain) continue;

    const fullName = typeof item.fullName === "string" ? item.fullName.trim() : "";
    const firstName =
      (typeof item.firstName === "string" && item.firstName.trim()) ||
      (fullName ? fullName.split(/\s+/)[0] : undefined);
    const lastName =
      (typeof item.lastName === "string" && item.lastName.trim()) ||
      (fullName && fullName.includes(" ") ? fullName.split(/\s+/).slice(1).join(" ") : undefined);
    const rawCompany =
      (typeof item.companyName === "string" && item.companyName.trim()) ||
      (typeof item.company === "string" && item.company.trim()) ||
      (typeof item.title === "string" && item.title.trim()) ||
      undefined;

    leads.push({
      email: email && email.includes("@") ? email : undefined,
      firstName: firstName || undefined,
      lastName: lastName || undefined,
      jobTitle: typeof item.jobTitle === "string" ? item.jobTitle.trim() : undefined,
      companyName: domain ? cleanBrandName(rawCompany, domain) : rawCompany,
      companyDomain: domain,
      website: domain ? `https://${domain}` : undefined,
      source: "apify",
    });
  }
  return leads;
}

/**
 * Runs the `code_crafter/leads-finder` Apify Actor synchronously (when `APIFY_API_TOKEN` is set)
 * and returns normalized lead objects with validated emails where available.
 */
export async function runApifyLeadsFinder(input: {
  query: string;
  jobTitles?: string[];
  locations?: string[];
  fetchCount?: number;
}): Promise<DiscoveredLead[]> {
  const token = process.env.APIFY_API_TOKEN?.trim();
  if (!token) return [];

  const payload: Record<string, unknown> = {
    fetch_count: Math.min(10_000, Math.max(10, input.fetchCount ?? 500)),
    query: input.query.trim(),
    email_status: ["validated"],
  };
  if (input.jobTitles?.length) payload.contact_job_title = input.jobTitles;
  if (input.locations?.length) payload.contact_location = input.locations;

  const res = await fetch(
    `https://api.apify.com/v2/acts/code_crafter~leads-finder/run-sync-get-dataset-items?clean=true&timeout=45`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(50_000),
    },
  );
  if (!res.ok) return [];
  const items = (await res.json()) as Record<string, unknown>[];
  if (!Array.isArray(items)) return [];

  const leads: DiscoveredLead[] = [];
  for (const item of items) {
    const emailRaw =
      (typeof item.email === "string" && item.email) ||
      (typeof item.work_email === "string" && item.work_email) ||
      (typeof item.contactEmail === "string" && item.contactEmail) ||
      "";
    const email = emailRaw.trim().toLowerCase();
    if (!email || !email.includes("@")) continue;

    const rawSite =
      (typeof item.company_website === "string" && item.company_website) ||
      (typeof item.website === "string" && item.website) ||
      (typeof item.domain === "string" && item.domain) ||
      email.split("@")[1] ||
      "";
    const domain = normalizeDomain(rawSite) ?? normalizeDomain(email.split("@")[1] ?? "") ?? undefined;

    const fullName = typeof item.full_name === "string" ? item.full_name.trim() : "";
    const firstName =
      (typeof item.first_name === "string" && item.first_name.trim()) ||
      (typeof item.firstName === "string" && item.firstName.trim()) ||
      (fullName ? fullName.split(/\s+/)[0] : undefined);
    const lastName =
      (typeof item.last_name === "string" && item.last_name.trim()) ||
      (typeof item.lastName === "string" && item.lastName.trim()) ||
      (fullName && fullName.includes(" ") ? fullName.split(/\s+/).slice(1).join(" ") : undefined);
    const rawCompany =
      (typeof item.company_name === "string" && item.company_name.trim()) ||
      (typeof item.companyName === "string" && item.companyName.trim()) ||
      (typeof item.company === "string" && item.company.trim()) ||
      undefined;
    const jobTitle =
      (typeof item.job_title === "string" && item.job_title.trim()) ||
      (typeof item.title === "string" && item.title.trim()) ||
      undefined;

    leads.push({
      email,
      firstName: firstName || undefined,
      lastName: lastName || undefined,
      jobTitle: jobTitle || undefined,
      companyName: domain ? cleanBrandName(rawCompany, domain) : rawCompany,
      companyDomain: domain,
      website: domain ? `https://${domain}` : undefined,
      source: "apify",
    });
  }
  return leads;
}
