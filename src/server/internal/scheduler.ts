import "server-only";
import { and, asc, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  campaignLeads,
  campaignSteps,
  companyProfiles,
  internalCampaigns,
  outreachMessages,
  suppressionEntries,
} from "@/db/schema";
import { personalizeEmail } from "./ai";
import { markMailboxError, markMailboxSent, pickReadyMailbox } from "./mailboxes";
import { sendViaMailbox } from "./mailer";

const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function isSendDay(sendDays: string[], now = new Date()): boolean {
  const today = DAY_NAMES[now.getUTCDay()];
  return sendDays.map((d) => d.toLowerCase()).includes(today);
}

/** Checks whether an email or its domain is suppressed for this account. */
export async function isSuppressed(accountId: string, email: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  const domain = cleanEmail.split("@")[1] ?? "";
  const [hit] = await db
    .select({ id: suppressionEntries.id })
    .from(suppressionEntries)
    .where(
      and(
        eq(suppressionEntries.accountId, accountId),
        or(
          and(eq(suppressionEntries.kind, "email"), eq(suppressionEntries.value, cleanEmail)),
          ...(domain ? [and(eq(suppressionEntries.kind, "domain"), eq(suppressionEntries.value, domain))] : []),
        ),
      ),
    )
    .limit(1);
  return Boolean(hit);
}

/**
 * Runs one atomic internal send tick:
 * - Picks active campaigns on an allowed send day with an active account
 * - Claims up to `maxSends` due leads with `FOR UPDATE SKIP LOCKED`
 * - Enforces suppression list, mailbox warmup cap, and minimum spacing gap
 * - Chains next follow-up step automatically
 */
export async function runInternalSendTick(
  now = new Date(),
  maxSends = 5,
): Promise<{ sent: number; skipped: number; errors: number }> {
  let sent = 0;
  let skipped = 0;
  let errors = 0;

  const campaigns = await db
    .select({ campaign: internalCampaigns, accountStatus: accounts.status })
    .from(internalCampaigns)
    .innerJoin(accounts, eq(accounts.id, internalCampaigns.accountId))
    .where(and(eq(internalCampaigns.status, "active"), eq(accounts.status, "active")));

  for (const { campaign } of campaigns) {
    if (sent >= maxSends) break;
    if (!isSendDay(campaign.sendDays, now)) continue;

    const steps = await db
      .select()
      .from(campaignSteps)
      .where(eq(campaignSteps.campaignId, campaign.id))
      .orderBy(asc(campaignSteps.stepNumber));
    if (steps.length === 0) continue;

    const mailbox = await pickReadyMailbox(campaign.accountId, now);
    if (!mailbox) continue;

    // Claim one due lead atomically so parallel cron ticks never double-send.
    const [lead] = await db.transaction(async (tx) => {
      return tx
        .select()
        .from(campaignLeads)
        .where(
          and(
            eq(campaignLeads.campaignId, campaign.id),
            or(
              and(eq(campaignLeads.status, "pending"), eq(campaignLeads.currentStep, 0)),
              and(eq(campaignLeads.status, "contacted"), lte(campaignLeads.nextSendAt, now)),
            ),
            or(isNull(campaignLeads.nextSendAt), lte(campaignLeads.nextSendAt, now)),
          ),
        )
        .orderBy(asc(campaignLeads.nextSendAt), asc(campaignLeads.createdAt))
        .limit(1)
        .for("update", { skipLocked: true });
    });

    if (!lead) continue;

    if (await isSuppressed(campaign.accountId, lead.email)) {
      await db
        .update(campaignLeads)
        .set({ status: "unsubscribed", nextSendAt: null })
        .where(eq(campaignLeads.id, lead.id));
      skipped++;
      continue;
    }

    const nextStepNum = lead.currentStep + 1;
    const step = steps.find((s) => s.stepNumber === nextStepNum);
    if (!step) {
      await db
        .update(campaignLeads)
        .set({ status: "completed", nextSendAt: null })
        .where(eq(campaignLeads.id, lead.id));
      skipped++;
      continue;
    }

    // Grab previous outbound Message-ID so follow-ups stay in the same thread.
    const [prevMsg] = await db
      .select({ messageId: outreachMessages.messageId, referencesHeader: outreachMessages.referencesHeader })
      .from(outreachMessages)
      .where(and(eq(outreachMessages.leadId, lead.id), eq(outreachMessages.direction, "outbound")))
      .orderBy(desc(outreachMessages.sentAt))
      .limit(1);

    const [profile] = await db
      .select()
      .from(companyProfiles)
      .where(eq(companyProfiles.accountId, campaign.accountId))
      .limit(1);

    const profileParts = [
      profile?.about ? `About sender company: ${profile.about}` : "",
      profile?.facts ? `Key facts: ${profile.facts}` : "",
      profile?.avoid ? `Things to avoid: ${profile.avoid}` : "",
      profile?.meetingLink ? `Meeting link (only if natural): ${profile.meetingLink}` : "",
      campaign.offer ? `Offer: ${campaign.offer}` : "",
      campaign.targetingBrief ? `Target audience: ${campaign.targetingBrief}` : "",
      campaign.instructions ? `Instructions: ${campaign.instructions}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const copy = await personalizeEmail({
      subjectTemplate: step.subjectTemplate,
      bodyTemplate: step.bodyTemplate,
      instructions: profileParts,
      firstName: lead.firstName,
      companyName: lead.companyName,
      jobTitle: lead.jobTitle,
      siteSnippet: lead.siteSnippet,
      stepNumber: nextStepNum,
      useAi: step.useAiPersonalization,
    });

    const subject = nextStepNum > 1 && prevMsg ? (copy.subject.startsWith("Re:") ? copy.subject : `Re: ${copy.subject}`) : copy.subject;
    const references = prevMsg
      ? [prevMsg.referencesHeader, prevMsg.messageId].filter(Boolean).join(" ")
      : null;

    try {
      const { messageId } = await sendViaMailbox(mailbox, {
        to: lead.email,
        subject,
        text: copy.body,
        inReplyTo: prevMsg?.messageId ?? null,
        references,
        includeUnsubscribeHeader: true,
      });

      const followingStep = steps.find((s) => s.stepNumber === nextStepNum + 1);
      const nextSendAt = followingStep
        ? new Date(now.getTime() + followingStep.delayDays * 24 * 60 * 60 * 1000)
        : null;

      await db.transaction(async (tx) => {
        await tx.insert(outreachMessages).values({
          accountId: campaign.accountId,
          campaignId: campaign.id,
          leadId: lead.id,
          mailboxId: mailbox.id,
          direction: "outbound",
          stepNumber: nextStepNum,
          messageId,
          inReplyTo: prevMsg?.messageId ?? null,
          referencesHeader: references,
          fromEmail: mailbox.email,
          toEmail: lead.email,
          subject,
          bodyText: copy.body,
          sentAt: now,
        });
        await tx
          .update(campaignLeads)
          .set({
            assignedMailboxId: lead.assignedMailboxId ?? mailbox.id,
            status: followingStep ? "contacted" : "completed",
            currentStep: nextStepNum,
            lastSentAt: now,
            nextSendAt,
          })
          .where(eq(campaignLeads.id, lead.id));
        await markMailboxSent(mailbox.id, now);
      });
      sent++;
    } catch (err) {
      await markMailboxError(mailbox.id, err instanceof Error ? err.message : "Send failed");
      errors++;
    }
  }

  return { sent, skipped, errors };
}

/** Returns quick summary stats for an internal campaign. */
export async function getInternalCampaignCounts(campaignId: string) {
  const [row] = await db
    .select({
      total: sql<string>`count(*)`,
      pending: sql<string>`count(*) filter (where ${campaignLeads.status} = 'pending')`,
      contacted: sql<string>`count(*) filter (where ${campaignLeads.status} = 'contacted')`,
      replied: sql<string>`count(*) filter (where ${campaignLeads.status} = 'replied')`,
      hot: sql<string>`count(*) filter (where ${campaignLeads.leadTag} = 'hot')`,
      bounced: sql<string>`count(*) filter (where ${campaignLeads.status} = 'bounced')`,
    })
    .from(campaignLeads)
    .where(eq(campaignLeads.campaignId, campaignId));
  return {
    total: Number(row?.total ?? 0),
    pending: Number(row?.pending ?? 0),
    contacted: Number(row?.contacted ?? 0),
    replied: Number(row?.replied ?? 0),
    hot: Number(row?.hot ?? 0),
    bounced: Number(row?.bounced ?? 0),
  };
}
