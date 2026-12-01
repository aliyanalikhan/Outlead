import { test as base, expect, type Page } from "@playwright/test";
import { randomBytes, randomInt } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { dbUrlFor } from "../../scripts/test-db.mjs";

export { expect };

const octet = () => randomInt(1, 255);

// Each test gets its own client IP, so rate limits stay on without tests tripping them.
export const test = base.extend({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, provide) => {
    await provide({ ...extraHTTPHeaders, "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` });
  },
});

export const uniqueEmail = (prefix: string) =>
  `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}@example.test`;

export const strongPassword = () => `Aa1!${randomBytes(18).toString("base64url")}`;

export type Mail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  sentAt: string;
};

const mailDir = () => path.join(".mail", process.env.E2E_DB!);

/** Every mail sent to the recipient so far, newest first. */
export async function mailsFor(to: string, opts: { subjectIncludes?: string } = {}) {
  const names = await readdir(mailDir()).catch(() => []);
  const mails: Mail[] = [];
  // File names start with a millisecond timestamp, so reverse order is newest first.
  for (const name of names.filter((n) => n.endsWith(".json")).sort().reverse()) {
    const mail = JSON.parse(await readFile(path.join(mailDir(), name), "utf8")) as Mail;
    if (mail.to.toLowerCase() !== to.toLowerCase()) continue;
    if (opts.subjectIncludes && !mail.subject.includes(opts.subjectIncludes)) continue;
    mails.push(mail);
  }
  return mails;
}

/** Newest mail for the recipient, waiting up to 15 s. */
export async function latestMail(to: string, opts: { subjectIncludes?: string } = {}): Promise<Mail> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const [mail] = await mailsFor(to, opts);
    if (mail) return mail;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`No mail for ${to} in ${mailDir()}`);
}

export function extractLink(mail: Mail): string {
  const link = mail.text.match(/https?:\/\/\S+/)?.[0];
  if (!link) throw new Error(`No link in mail "${mail.subject}"`);
  return link;
}

export async function signUpAndVerify(
  page: Page,
  opts: { name?: string; company?: string; email?: string; password?: string } = {},
) {
  const account = {
    name: opts.name ?? "Test Person",
    company: opts.company ?? "Test Company",
    email: opts.email ?? uniqueEmail("user"),
    password: opts.password ?? strongPassword(),
  };
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(account.name);
  await page.getByLabel("Company name").fill(account.company);
  await page.getByLabel("Work email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => url.pathname === "/verify-email");
  const mail = await latestMail(account.email, { subjectIncludes: "Verify your email" });
  await page.goto(extractLink(mail));
  await page.waitForURL((url) => url.pathname.startsWith("/app"));
  return account;
}

export async function queryDb<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const client = new Client({ connectionString: dbUrlFor(process.env.E2E_DB!) });
  await client.connect();
  try {
    return (await client.query(sql, params)).rows as T[];
  } finally {
    await client.end();
  }
}
