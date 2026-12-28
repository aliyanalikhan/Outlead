// Seed helpers for the internal (own-mailbox) outreach tables.
// Times are passed as JS dates: the app compares them at millisecond precision.
import { randomUUID } from "node:crypto";
import { db, pool } from "@/db";
import { ensureAccount } from "@/db/ensure-account";
import { campaignLeads, campaignSteps, internalCampaigns, mailboxes, outreachMessages } from "@/db/schema";

export async function seedAccount() {
  const userId = randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, company, terms_version) values ($1, 'U', $2, 'C', 'v')`,
    [userId, `${userId}@example.test`],
  );
  const accountId = await ensureAccount(userId);
  await pool.query("update wallets set balance_micros = 1000000 where account_id = $1", [accountId]);
  return accountId;
}

export async function seedMailbox(accountId: string, values: Partial<typeof mailboxes.$inferInsert> = {}) {
  const [row] = await db
    .insert(mailboxes)
    .values({ accountId, email: `${randomUUID()}@gmail.test`, appPasswordEnc: "unused", ...values })
    .returning();
  return row;
}

/** An active campaign that sends every day, with AI personalisation off. */
export async function seedCampaign(accountId: string, delays = [0, 3]) {
  const [campaign] = await db
    .insert(internalCampaigns)
    .values({ accountId, name: "Test", status: "active", sendDays: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], sendStartHour: 0, sendEndHour: 24 })
    .returning();
  await db.insert(campaignSteps).values(
    delays.map((delayDays, i) => ({
      campaignId: campaign.id,
      stepNumber: i + 1,
      delayDays,
      subjectTemplate: `Step ${i + 1}`,
      bodyTemplate: "Hello {{first_name}}",
      useAiPersonalization: false,
    })),
  );
  return campaign;
}

export async function seedLead(
  campaign: { id: string; accountId: string },
  values: Partial<typeof campaignLeads.$inferInsert> = {},
) {
  const [row] = await db
    .insert(campaignLeads)
    .values({ accountId: campaign.accountId, campaignId: campaign.id, email: `${randomUUID()}@lead.test`, ...values })
    .returning();
  return row;
}

export async function seedMessage(
  lead: { id: string; accountId: string; campaignId: string; email: string },
  values: Partial<typeof outreachMessages.$inferInsert> = {},
) {
  const [row] = await db
    .insert(outreachMessages)
    .values({
      accountId: lead.accountId,
      campaignId: lead.campaignId,
      leadId: lead.id,
      direction: "outbound",
      messageId: `<${randomUUID()}@example.test>`,
      fromEmail: "me@gmail.test",
      toEmail: lead.email,
      subject: "Quick question",
      bodyText: "Hi",
      sentAt: new Date(Date.now() - 60_000),
      ...values,
    })
    .returning();
  return row;
}
