import "server-only";
import { and, asc, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, campaignLeads, campaignSteps, companyProfiles, internalCampaigns, outreachMessages, wallets } from "@/db/schema";
import { personalizeEmail } from "./ai";
import { walletHasCredit } from "./credit";
import { isOneAddress, researchCompany } from "./enrich";
import {
  CONNECTION_FAILED,
  markMailboxError,
  markMailboxSent,
  pickReadyMailbox,
  sendingAddress,
} from "./mailboxes";
import { sendViaMailbox } from "./mailer";
import { suppressionHits } from "./suppression";

const DAY_MS = 24 * 60 * 60 * 1000;
// Longer than the cron route's 60 s limit.
const CLAIM_LEASE_MS = 15 * 60 * 1000;
const NETWORK_CODES = ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS"];
// Some servers refuse our own sender at RCPT TO as well.
const OWN_FAULT = /relay|quota|limit|sender/i;

type SendError = { command?: string; code?: string; responseCode?: number | false; response?: string };

/** Whether the server refused this recipient, as opposed to the sending account. */
function refusedRecipient({ command, responseCode, response = "" }: SendError): "for_now" | "for_good" | null {
  if (command !== "RCPT TO" || !responseCode || responseCode < 400) return null;
  if (responseCode < 500) return "for_now";
  const status = /^\d{3}[ -](\d\.\d{1,3}\.\d{1,3})\b/.exec(response)?.[1];
  const forGood = status
    ? /^5\.(2\.|1\.(?![78]$))/.test(status)
    : (responseCode === 550 || responseCode === 553) && !OWN_FAULT.test(response);
  return forGood ? "for_good" : null;
}

/** Weekday ("mon") and hour (0-23) at `now` in `timeZone`. An unknown zone counts as UTC. */
export function localTime(now: Date, timeZone: string): { day: string; hour: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(now);
  } catch {
    return localTime(now, "UTC");
  }
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: part("weekday").toLowerCase(), hour: Number(part("hour")) % 24 };
}

export function isSendDay(sendDays: string[], now = new Date(), timeZone = "UTC"): boolean {
  const { day } = localTime(now, timeZone);
  return sendDays.map((d) => d.toLowerCase()).includes(day);
}

/** Whether `now` is on an allowed day and inside the working hours, in the campaign's own time zone. */
export function inSendWindow(
  campaign: { sendDays: string[]; timezone: string; sendStartHour: number; sendEndHour: number },
  now = new Date(),
): boolean {
  const { day, hour } = localTime(now, campaign.timezone);
  return (
    campaign.sendDays.map((d) => d.toLowerCase()).includes(day) &&
    hour >= campaign.sendStartHour &&
    hour < campaign.sendEndHour
  );
}

// Any fixed number: the key for the send tick's advisory lock.
const SEND_LOCK = 72_311;

/**
 * Runs one internal send tick. Overlapping runs (GitHub and Vercel cron) would both pass a mailbox's
 * spacing and cap checks, so only one runs at a time; the other returns at once.
 * `deadline` stops starting new sends, so a run fits in the cron route's time limit.
 */
export async function runInternalSendTick(
  now = new Date(),
  maxSends = 20,
  deadline = Number.POSITIVE_INFINITY,
): Promise<{ sent: number; skipped: number; errors: number }> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ ok: boolean }>(sql`select pg_try_advisory_xact_lock(${SEND_LOCK}) as ok`);
    if (!rows[0]?.ok) return { sent: 0, skipped: 0, errors: 0 };
    // A run frozen by the host after the cron route answers would keep the lock: Postgres ends it after this.
    await tx.execute(sql`set local idle_in_transaction_session_timeout = '120s'`);
    return sendDue(now, maxSends, deadline);
  });
}

/**
 * - Picks active campaigns in their send window, in random order so no campaign is always last
 * - Claims due leads with `FOR UPDATE SKIP LOCKED`, while a mailbox is ready and the campaign is under its daily limit
 * - Enforces suppression list, mailbox warmup cap, and minimum spacing gap
 * - Chains next follow-up step automatically
 */
async function sendDue(now: Date, maxSends: number, deadline: number) {
  let sent = 0;
  let skipped = 0;
  let errors = 0;

  const campaigns = await db
    .select({ campaign: internalCampaigns })
    .from(internalCampaigns)
    .innerJoin(accounts, eq(accounts.id, internalCampaigns.accountId))
    .innerJoin(wallets, eq(wallets.accountId, accounts.id))
    .where(and(eq(internalCampaigns.status, "active"), eq(accounts.status, "active"), walletHasCredit))
    .orderBy(sql`random()`);

  for (const { campaign } of campaigns) {
    if (sent >= maxSends || Date.now() >= deadline) break;
    if (!inSendWindow(campaign, now)) continue;

    const steps = await db
      .select()
      .from(campaignSteps)
      .where(eq(campaignSteps.campaignId, campaign.id))
      .orderBy(asc(campaignSteps.stepNumber));
    if (steps.length === 0) continue;

    // A rolling 24 hours, so the limit needs no time zone.
    const [{ count: sentLastDay }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(outreachMessages)
      .where(
        and(
          eq(outreachMessages.campaignId, campaign.id),
          eq(outreachMessages.direction, "outbound"),
          gte(outreachMessages.sentAt, new Date(now.getTime() - DAY_MS)),
        ),
      );
    let campaignBudget = campaign.dailyLimit - sentLastDay;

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

    while (campaignBudget > 0 && sent < maxSends && Date.now() < deadline) {
      const mailbox = await pickReadyMailbox(campaign.accountId, now);
      if (!mailbox) break;

      // Claim one due lead. The row lock ends with the transaction, so a lease on nextSendAt keeps other ticks off.
      // shortcut: a failed send waits out the lease, and a run cut off after the mail server accepted but before the
      // message was stored sends again; closing that needs a stored send attempt.
      const [lead] = await db.transaction(async (tx) => {
        const [due] = await tx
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
        if (!due) return [];
        return tx
          .update(campaignLeads)
          .set({ nextSendAt: new Date(now.getTime() + CLAIM_LEASE_MS) })
          .where(eq(campaignLeads.id, due.id))
          .returning();
      });

      if (!lead) break;

      // Not sendable: a failed send would mark the mailbox errored, and the block list can't check it.
      if (!isOneAddress(lead.email)) {
        await db.update(campaignLeads).set({ status: "completed", nextSendAt: null }).where(eq(campaignLeads.id, lead.id));
        skipped++;
        continue;
      }

      const hits = await suppressionHits(campaign.accountId, lead.email);
      if (hits.length > 0) {
        // A manual block is "completed": it is never claimed again, so removing the block cannot restart it.
        const status = hits.some((h) => h.reason === "unsubscribe")
          ? "unsubscribed"
          : hits.some((h) => h.reason === "bounce")
            ? "bounced"
            : "completed";
        await db.update(campaignLeads).set({ status, nextSendAt: null }).where(eq(campaignLeads.id, lead.id));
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
        .select({
          messageId: outreachMessages.messageId,
          referencesHeader: outreachMessages.referencesHeader,
          subject: outreachMessages.subject,
        })
        .from(outreachMessages)
        .where(and(eq(outreachMessages.leadId, lead.id), eq(outreachMessages.direction, "outbound")))
        .orderBy(desc(outreachMessages.sentAt))
        .limit(1);

      const research = step.useAiPersonalization
        ? (await researchCompany(lead.companyDomain, lead.email)) || lead.siteSnippet
        : null;

      const copy = await personalizeEmail({
        subjectTemplate: step.subjectTemplate,
        bodyTemplate: step.bodyTemplate,
        instructions: profileParts,
        firstName: lead.firstName,
        companyName: lead.companyName,
        jobTitle: lead.jobTitle,
        research,
        senderName: mailbox.displayName,
        stepNumber: nextStepNum,
        useAi: step.useAiPersonalization,
      });
      // No AI copy: send nothing. The claim lease retries this lead on a later tick.
      if (!copy) {
        errors++;
        continue;
      }

      // A follow-up answers the thread, so it keeps the subject the lead already saw.
      const subject = nextStepNum > 1 && prevMsg?.subject ? replySubject(prevMsg.subject) : copy.subject;
      const body = withFooter(copy.body, profile?.postalAddress);
      const references = prevMsg
        ? [prevMsg.referencesHeader, prevMsg.messageId].filter(Boolean).join(" ")
        : null;

      // The user or the lead may have written since the claim. Narrows the window; takes no lock.
      const [current] = await db
        .select({ status: campaignLeads.status, nextSendAt: campaignLeads.nextSendAt })
        .from(campaignLeads)
        .where(eq(campaignLeads.id, lead.id));
      if (current?.status !== lead.status || current.nextSendAt?.getTime() !== lead.nextSendAt?.getTime()) {
        skipped++;
        continue;
      }

      try {
        const { messageId } = await sendViaMailbox(mailbox, {
          to: lead.email,
          subject,
          text: body,
          inReplyTo: prevMsg?.messageId ?? null,
          references,
          includeUnsubscribeHeader: true,
        });

        const followingStep = steps.find((s) => s.stepNumber === nextStepNum + 1);
        const nextSendAt = followingStep ? new Date(now.getTime() + followingStep.delayDays * DAY_MS) : null;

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
            fromEmail: sendingAddress(mailbox),
            mailboxEmail: mailbox.email,
            toEmail: lead.email,
            subject,
            bodyText: body,
            sentAt: now,
          });
          await tx
            .update(campaignLeads)
            .set({
              assignedMailboxId: lead.assignedMailboxId ?? mailbox.id,
              currentStep: nextStepNum,
              lastSentAt: now,
            })
            .where(eq(campaignLeads.id, lead.id));
          // Only if unchanged, so a manual or incoming reply during the send is not overwritten.
          await tx
            .update(campaignLeads)
            .set({ status: followingStep ? "contacted" : "completed", nextSendAt })
            .where(
              and(
                eq(campaignLeads.id, lead.id),
                eq(campaignLeads.status, lead.status),
                lead.nextSendAt ? eq(campaignLeads.nextSendAt, lead.nextSendAt) : isNull(campaignLeads.nextSendAt),
              ),
            );
          await markMailboxSent(mailbox.id, now);
        });
        sent++;
        campaignBudget--;
      } catch (err) {
        const failure = err as SendError;
        const refused = refusedRecipient(failure);
        if (refused === "for_good") {
          // No do-not-contact entry: those are permanent (D-06).
          await db
            .update(campaignLeads)
            .set({ status: "bounced", leadTag: "bounce", nextSendAt: null })
            .where(eq(campaignLeads.id, lead.id));
        } else if (!refused) {
          // "for_now" changes nothing: the lease retries it. A missing responseCode is false, and false < 500.
          const unreachable =
            NETWORK_CODES.includes(failure.code ?? "") || (!!failure.responseCode && failure.responseCode < 500);
          const message = err instanceof Error ? err.message : "Send failed";
          await markMailboxError(mailbox.id, (unreachable ? CONNECTION_FAILED : "") + message);
        }
        errors++;
      }
    }
  }

  return { sent, skipped, errors };
}

export const replySubject = (subject: string) => (/^re:/i.test(subject) ? subject : `Re: ${subject}`);

/** The opt-out line and the sender's postal address that anti-spam laws ask for, added by code so AI can't drop it. */
export function withFooter(body: string, postalAddress?: string | null): string {
  const address = postalAddress?.trim();
  return `${body}\n\n--\n${address ? `${address}\n` : ""}Not relevant? Reply "stop" and I won't email you again.`;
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
