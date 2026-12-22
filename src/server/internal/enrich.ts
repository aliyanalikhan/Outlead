import "server-only";
import { resolveMx } from "node:dns/promises";
import { z } from "zod";

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "10minutemail.com",
  "tempmail.com",
  "yopmail.com",
  "trashmail.com",
  "throwawaymail.com",
  "fakeinbox.com",
  "sharklasers.com",
]);

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const IGNORED_EXT = /\.(png|jpe?g|gif|svg|webp|css|js|woff2?|pdf)$/i;
const IGNORED_LOCAL = /^(noreply|no-reply|donotreply|privacy|abuse|postmaster|mailer-daemon|sentry|support@sentry)/i;

export function normalizeDomain(input: string): string | null {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0];
  if (!cleaned || !cleaned.includes(".") || /\s/.test(cleaned)) return null;
  return cleaned;
}

// Nodemailer reads separators, display names, comments and group syntax in a recipient string.
export function isOneAddress(value: string): boolean {
  return z.email().safeParse(value).success;
}

export function isDisposableDomain(domain: string): boolean {
  return DISPOSABLE_DOMAINS.has(domain.toLowerCase());
}

/** Verifies domain has at least one MX record via built-in Node DNS (works on Vercel). */
export async function hasValidMx(domain: string): Promise<boolean> {
  const clean = normalizeDomain(domain);
  if (!clean || isDisposableDomain(clean)) return false;
  try {
    const records = await resolveMx(clean);
    return records.length > 0;
  } catch {
    return false;
  }
}

/** Extracts clean business email addresses from HTML text. */
export function extractEmailsFromHtml(html: string, targetDomain?: string): string[] {
  const found = new Set<string>();
  const matches = html.match(EMAIL_RE) ?? [];
  const normTarget = targetDomain ? normalizeDomain(targetDomain) : null;

  for (const m of matches) {
    const email = m.toLowerCase().trim();
    if (IGNORED_EXT.test(email)) continue;
    const [local, domain] = email.split("@");
    if (!local || !domain || IGNORED_LOCAL.test(local)) continue;
    if (isDisposableDomain(domain)) continue;
    if (normTarget && domain !== normTarget && !domain.endsWith(`.${normTarget}`)) continue;
    found.add(email);
  }
  return Array.from(found);
}

/** Extracts a plain-text snippet from HTML for LLM personalization. */
export function extractSiteSnippet(html: string, maxLen = 500): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OutleadBot/1.0)" },
      redirect: "follow",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 500_000);
  } catch {
    return null;
  }
}

/** A plain name with a letter TLD: no IP address, no "localhost", no port. Users type these hosts in. */
export const isPublicHostname = (host: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host);

const FREE_MAIL = /^(gmail|googlemail|yahoo|outlook|hotmail|live|icloud|aol|proton|protonmail)\./;

/** Text from the lead's company website, for writing their email. Empty when there is nothing to read. */
export async function researchCompany(companyDomain: string | null, email: string): Promise<string> {
  const domain = normalizeDomain(companyDomain || email.split("@")[1] || "");
  // The domain can come from a CSV, so only a plain public hostname is fetched.
  if (!domain || !isPublicHostname(domain) || FREE_MAIL.test(domain)) return "";
  const pages = await Promise.all(["/", "/about"].map((path) => fetchHtml(`https://${domain}${path}`)));
  return pages
    .map((html) => (html ? extractSiteSnippet(html, 2000) : ""))
    .filter(Boolean)
    .join("\n");
}

/** Scrapes a company site (/, /contact, /about) for published emails + personalization snippet. */
export async function enrichDomain(rawDomain: string): Promise<{
  domain: string;
  emails: string[];
  siteSnippet: string;
  mxOk: boolean;
}> {
  const domain = normalizeDomain(rawDomain);
  if (!domain) return { domain: rawDomain, emails: [], siteSnippet: "", mxOk: false };

  const mxOk = await hasValidMx(domain);
  const emails = new Set<string>();
  let siteSnippet = "";

  for (const path of ["/", "/contact", "/about"]) {
    const html = await fetchHtml(`https://${domain}${path}`);
    if (!html) continue;
    if (path === "/" && !siteSnippet) siteSnippet = extractSiteSnippet(html);
    for (const e of extractEmailsFromHtml(html, domain)) emails.add(e);
    if (emails.size >= 3) break;
  }

  return { domain, emails: Array.from(emails), siteSnippet, mxOk };
}

/** Optional Hunter.io free-tier email verification (50 free/mo). */
export async function verifyWithHunter(email: string): Promise<"hunter_ok" | "invalid" | null> {
  const key = process.env.HUNTER_API_KEY?.trim();
  if (!key) return null;
  try {
    const res = await fetch(
      `https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(email)}&api_key=${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(8_000) },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { status?: string } };
    const status = json.data?.status;
    if (status === "valid" || status === "accept_all") return "hunter_ok";
    if (status === "invalid") return "invalid";
    return null;
  } catch {
    return null;
  }
}
