import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companyProfiles } from "@/db/schema";
import type { CompanyProfileData } from "./instructions";

export async function getProfile(accountId: string): Promise<CompanyProfileData> {
  const [row] = await db
    .select()
    .from(companyProfiles)
    .where(eq(companyProfiles.accountId, accountId));
  return {
    about: row?.about ?? "",
    facts: row?.facts ?? "",
    avoid: row?.avoid ?? "",
    meetingLink: row?.meetingLink ?? "",
  };
}

export async function saveProfile(accountId: string, data: CompanyProfileData) {
  await db
    .insert(companyProfiles)
    .values({
      accountId,
      about: data.about,
      facts: data.facts,
      avoid: data.avoid,
      meetingLink: data.meetingLink,
    })
    .onConflictDoUpdate({
      target: companyProfiles.accountId,
      set: {
        about: data.about,
        facts: data.facts,
        avoid: data.avoid,
        meetingLink: data.meetingLink,
        updatedAt: new Date(),
      },
    });
}
