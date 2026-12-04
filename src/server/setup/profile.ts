import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { companyProfiles } from "@/db/schema";
import { PROFILE_BLOCK_LIMIT, PROFILE_LIMITS } from "@/lib/setup-options";
import { OutreachError } from "@/server/outreach/service";
import { type CompanyProfileData, profileBlock } from "./instructions";

const field = (label: string, max: number) =>
  z.string().trim().max(max, `Keep ${label} under ${max} characters.`);
const schema = z.object({
  about: field("About", PROFILE_LIMITS.about),
  facts: field("Facts", PROFILE_LIMITS.facts),
  avoid: field("Things to avoid", PROFILE_LIMITS.avoid),
  meetingLink: field("the meeting link", PROFILE_LIMITS.meetingUrl).refine(
    (v) => v === "" || z.url({ protocol: /^https$/ }).safeParse(v).success,
    "Enter a meeting link starting with https://, or leave it empty.",
  ),
});

/** The saved profile, or null when the customer has never saved one. */
export async function findProfile(accountId: string): Promise<CompanyProfileData | null> {
  const [row] = await db.select().from(companyProfiles).where(eq(companyProfiles.accountId, accountId));
  return row ? { about: row.about, facts: row.facts, avoid: row.avoid, meetingLink: row.meetingLink } : null;
}

export async function getProfile(accountId: string): Promise<CompanyProfileData> {
  return (await findProfile(accountId)) ?? { about: "", facts: "", avoid: "", meetingLink: "" };
}

export async function saveProfile(accountId: string, input: CompanyProfileData) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new OutreachError(parsed.error.issues[0].message);
  const over = profileBlock(parsed.data).length - PROFILE_BLOCK_LIMIT;
  if (over > 0) throw new OutreachError(`Your company profile is ${over} characters too long.`);
  await db
    .insert(companyProfiles)
    .values({ accountId, ...parsed.data })
    .onConflictDoUpdate({ target: companyProfiles.accountId, set: { ...parsed.data, updatedAt: new Date() } });
  return parsed.data;
}
