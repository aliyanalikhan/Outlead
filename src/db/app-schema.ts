import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

// Money is whole micro-USD (exact up to about $9B). Never floats.
const micros = (name: string) => bigint(name, { mode: "number" });
const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Tenant anchor: one user is one account in v1. */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("active"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [check("accounts_status_chk", sql`${t.status} in ('active','suspended')`)],
).enableRLS();

/** Which upstream project belongs to which account. */
export const expleeProjects = pgTable(
  "explee_projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    expleeProjectId: integer("explee_project_id").unique(), // null until Explee returns it
    domain: text("domain").notNull().unique(),
    status: text("status").notNull().default("creating"),
    dailyBudgetUsd: integer("daily_budget_usd").notNull().default(0), // in effect; upstream dollars, before markup
    chosenBudgetUsd: integer("chosen_budget_usd").notNull().default(0), // what the customer asked for
    // Confirmed or observed provider budget, or a higher one already being sent.
    upstreamBudgetUsd: integer("upstream_budget_usd"),
    holdMicros: micros("hold_micros").notNull().default(0), // this project's share of wallets.held_micros
    budgetLoweredAt: ts("budget_lowered_at"),
    autoManage: boolean("auto_manage").notNull().default(false),
    // True until the first Approve: the budget stays 0 and setDailyBudget refuses.
    reviewGate: boolean("review_gate").notNull().default(false),
    lastSyncedAt: ts("last_synced_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("explee_projects_status_chk", sql`${t.status} in ('creating','ready','failed','suspended')`),
    index("explee_projects_account_idx").on(t.accountId),
    check("explee_projects_budget_nonneg", sql`${t.dailyBudgetUsd} >= 0 and ${t.holdMicros} >= 0`),
    check("explee_projects_chosen_nonneg", sql`${t.chosenBudgetUsd} >= 0`),
    uniqueIndex("explee_projects_one_live_idx").on(t.accountId).where(sql`${t.status} <> 'failed'`),
  ],
).enableRLS();

/** Upstream spend already charged, per project and UTC day, so none is charged twice. */
export const outreachSpend = pgTable(
  "outreach_spend",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => expleeProjects.id),
    day: date("day").notNull(),
    providerMicros: micros("provider_micros").notNull(),
    chargedMicros: micros("charged_micros").notNull().default(0), // customer price taken
    absorbedMicros: micros("absorbed_micros").notNull().default(0), // customer price the owner absorbed
  },
  (t) => [primaryKey({ columns: [t.projectId, t.day] })],
).enableRLS();

/** What the customer has seen and approved, per provider campaign. */
export const campaignReviews = pgTable(
  "campaign_reviews",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => expleeProjects.id),
    expleeCampaignId: integer("explee_campaign_id").notNull(),
    firstSeenAt: ts("first_seen_at").notNull().defaultNow(),
    approvedAt: ts("approved_at"),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.expleeCampaignId] })],
).enableRLS();

export const wallets = pgTable(
  "wallets",
  {
    accountId: uuid("account_id")
      .primaryKey()
      .references(() => accounts.id),
    balanceMicros: micros("balance_micros").notNull().default(0),
    heldMicros: micros("held_micros").notNull().default(0),
    debtMicros: micros("debt_micros").notNull().default(0), // returned money already spent; paid first
    creditAlertLevel: smallint("credit_alert_level").notNull().default(0),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("wallets_held_nonneg", sql`${t.heldMicros} >= 0`),
    check("wallets_available_nonneg", sql`${t.balanceMicros} - ${t.heldMicros} >= 0`),
    check("wallets_debt_nonneg", sql`${t.debtMicros} >= 0`),
  ],
).enableRLS();

/** One paid data call: reserved first, then captured, released or expired. */
export const holds = pgTable(
  "holds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    action: text("action").notNull(),
    amountMicros: micros("amount_micros").notNull(),
    status: text("status").notNull().default("open"),
    capturedMicros: micros("captured_micros").notNull().default(0),
    providerMicros: micros("provider_micros").notNull().default(0),
    absorbedMicros: micros("absorbed_micros").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
    settledAt: ts("settled_at"),
  },
  (t) => [
    check("holds_status_chk", sql`${t.status} in ('open','captured','released','expired')`),
    check(
      "holds_amounts_nonneg",
      sql`${t.amountMicros} >= 0 and ${t.capturedMicros} >= 0 and ${t.providerMicros} >= 0 and ${t.absorbedMicros} >= 0`,
    ),
    index("holds_account_status_idx").on(t.accountId, t.status),
  ],
).enableRLS();

/** One processed refund or chargeback, keyed by the payment provider's adjustment id. */
export const creditReturns = pgTable(
  "credit_returns",
  {
    adjustmentId: text("adjustment_id").primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    transactionId: text("transaction_id").notNull(),
    action: text("action").notNull(),
    amountMicros: micros("amount_micros").notNull(), // credit taken back or restored
    debtMicros: micros("debt_micros").notNull().default(0), // debt added; negative when a reversal cancels debt
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("credit_returns_amount_nonneg", sql`${t.amountMicros} >= 0`),
    index("credit_returns_transaction_idx").on(t.transactionId),
  ],
).enableRLS();

/** Nightly drift record per account. Records only; it never moves money. */
export const reconciliations = pgTable(
  "reconciliations",
  {
    runDate: date("run_date").notNull(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    upstreamMicros: micros("upstream_micros").notNull(),
    recordedMicros: micros("recorded_micros").notNull(),
    chargedMicros: micros("charged_micros").notNull(),
    absorbedMicros: micros("absorbed_micros").notNull(),
    ledgerGapMicros: micros("ledger_gap_micros").notNull(),
    heldGapMicros: micros("held_gap_micros").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.runDate, t.accountId] })],
).enableRLS();

/** Append-only: a trigger refuses UPDATE and DELETE. */
export const walletLedger = pgTable(
  "wallet_ledger",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    entryType: text("entry_type").notNull(),
    amountMicros: micros("amount_micros").notNull(), // signed
    idempotencyKey: text("idempotency_key").notNull().unique(),
    refType: text("ref_type"),
    refId: text("ref_id"),
    createdBy: text("created_by"),
    paidMinor: micros("paid_minor"), // top-ups only: what Paddle charged, in minor currency units
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "wallet_ledger_type_chk",
      sql`${t.entryType} in ('topup','capture','refund','chargeback','adjustment','promo')`,
    ),
    check("wallet_ledger_nonzero", sql`${t.amountMicros} <> 0`),
    index("wallet_ledger_account_idx").on(t.accountId, t.createdAt),
  ],
).enableRLS();

export const priceBook = pgTable(
  "price_book",
  {
    action: text("action").notNull(),
    effectiveFrom: ts("effective_from").notNull(),
    expleeUnitCostMicros: micros("explee_unit_cost_micros").notNull(),
    markupBps: integer("markup_bps").notNull(),
    customerUnitPriceMicros: micros("customer_unit_price_micros").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.action, t.effectiveFrom] }),
    check(
      "price_book_nonneg",
      sql`${t.expleeUnitCostMicros} >= 0 and ${t.markupBps} >= 0 and ${t.customerUnitPriceMicros} >= 0`,
    ),
  ],
).enableRLS();

export const jobs = pgTable(
  "jobs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull().default({}),
    status: text("status").notNull().default("queued"),
    runAt: ts("run_at").notNull().defaultNow(),
    lockedUntil: ts("locked_until"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    lastError: text("last_error"),
    dedupeKey: text("dedupe_key").unique(), // NULLs never conflict
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("jobs_status_chk", sql`${t.status} in ('queued','running','done','dead')`),
    index("jobs_due_idx").on(t.status, t.runAt),
  ],
).enableRLS();

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    rawBody: text("raw_body").notNull(), // text, not jsonb: exact bytes allow re-verification
    receivedAt: ts("received_at").notNull().defaultNow(),
    processedAt: ts("processed_at"),
    error: text("error"),
  },
  (t) => [unique("webhook_events_provider_event_uq").on(t.provider, t.eventId)],
).enableRLS();

/** App rate limits (demo form). */
export const requestCounters = pgTable("request_counters", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: ts("expires_at").notNull(),
}).enableRLS();

// Mirrors of Paddle state, written only from verified webhooks.
// occurred_at is the event time: an older event never overwrites a newer one.
const eventTime = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });

export const customers = pgTable(
  "customers",
  {
    customerId: text("customer_id").primaryKey(), // Paddle ctm_ id
    email: text("email"), // null until a customer event arrives
    occurredAt: eventTime("occurred_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("customers_email_idx").on(sql`lower(${t.email})`)],
).enableRLS();

export const subscriptions = pgTable(
  "subscriptions",
  {
    subscriptionId: text("subscription_id").primaryKey(), // Paddle sub_ id
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.customerId),
    status: text("status").notNull(), // no CHECK: a new Paddle status must not break delivery
    priceId: text("price_id").notNull(),
    productId: text("product_id").notNull(),
    scheduledChangeAction: text("scheduled_change_action"),
    scheduledChangeAt: eventTime("scheduled_change_at"),
    occurredAt: eventTime("occurred_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("subscriptions_customer_idx").on(t.customerId)],
).enableRLS();

export const companyProfiles = pgTable("company_profiles", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id),
  about: text("about").notNull().default(""),
  facts: text("facts").notNull().default(""),
  avoid: text("avoid").notNull().default(""),
  meetingLink: text("meeting_link").notNull().default(""),
  // Shown under every cold email, as anti-spam laws require.
  postalAddress: text("postal_address").notNull().default(""),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}).enableRLS();

/** Dedicated sending mailboxes (separate Gmail / Workspace accounts, encrypted App Password). */
export const mailboxes = pgTable(
  "mailboxes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    email: text("email").notNull(),
    fromEmail: text("from_email"), // optional custom "From" address (e.g. Cloudflare-routed domain alias)
    displayName: text("display_name").notNull().default(""),
    smtpHost: text("smtp_host").notNull().default("smtp.gmail.com"),
    smtpPort: integer("smtp_port").notNull().default(587),
    imapHost: text("imap_host").notNull().default("imap.gmail.com"),
    imapPort: integer("imap_port").notNull().default(993),
    appPasswordEnc: text("app_password_enc").notNull(), // AES-256-GCM ciphertext; never sent to browser
    status: text("status").notNull().default("active"),
    lastError: text("last_error"),
    dailyCap: integer("daily_cap").notNull().default(25),
    warmupStartedAt: ts("warmup_started_at").notNull().defaultNow(),
    sentToday: integer("sent_today").notNull().default(0),
    sentTodayDate: date("sent_today_date"),
    lastSentAt: ts("last_sent_at"),
    lastImapUid: integer("last_imap_uid").notNull().default(0),
    lastSyncedAt: ts("last_synced_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("mailboxes_account_email_idx").on(t.accountId, t.email),
    index("mailboxes_account_idx").on(t.accountId),
    check("mailboxes_status_chk", sql`${t.status} in ('active','paused','error')`),
    check("mailboxes_daily_cap_chk", sql`${t.dailyCap} between 1 and 100`),
    check("mailboxes_sent_today_nonneg", sql`${t.sentToday} >= 0`),
  ],
).enableRLS();

/** Internal outreach campaigns (used when OUTREACH_PROVIDER=internal). */
export const internalCampaigns = pgTable(
  "internal_campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    name: text("name").notNull(),
    offer: text("offer").notNull().default(""),
    targetingBrief: text("targeting_brief").notNull().default(""),
    instructions: text("instructions").notNull().default(""),
    language: text("language").notNull().default("en"),
    status: text("status").notNull().default("draft"),
    dailyLimit: integer("daily_limit").notNull().default(75),
    sendDays: jsonb("send_days").$type<string[]>().notNull().default(["mon", "tue", "wed", "thu", "fri"]),
    // Sends only between these hours (start inclusive, end exclusive) in this IANA time zone.
    timezone: text("timezone").notNull().default("America/New_York"),
    sendStartHour: smallint("send_start_hour").notNull().default(8),
    sendEndHour: smallint("send_end_hour").notNull().default(17),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("internal_campaigns_account_idx").on(t.accountId),
    check("internal_campaigns_status_chk", sql`${t.status} in ('draft','active','paused','archived')`),
    check("internal_campaigns_daily_limit_chk", sql`${t.dailyLimit} >= 0`),
    check(
      "internal_campaigns_send_hours_chk",
      sql`${t.sendStartHour} between 0 and 23 and ${t.sendEndHour} between 1 and 24 and ${t.sendStartHour} < ${t.sendEndHour}`,
    ),
  ],
).enableRLS();

/** Drip sequence steps for an internal campaign (Step 1 + follow-ups). */
export const campaignSteps = pgTable(
  "campaign_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => internalCampaigns.id, { onDelete: "cascade" }),
    stepNumber: smallint("step_number").notNull(),
    delayDays: integer("delay_days").notNull().default(0),
    subjectTemplate: text("subject_template").notNull().default(""),
    bodyTemplate: text("body_template").notNull().default(""),
    useAiPersonalization: boolean("use_ai_personalization").notNull().default(true),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("campaign_steps_campaign_step_idx").on(t.campaignId, t.stepNumber),
    check("campaign_steps_number_chk", sql`${t.stepNumber} >= 1`),
    check("campaign_steps_delay_nonneg", sql`${t.delayDays} >= 0`),
  ],
).enableRLS();

/** Leads belonging to an internal campaign, with send state and reply classification. */
export const campaignLeads = pgTable(
  "campaign_leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => internalCampaigns.id, { onDelete: "cascade" }),
    assignedMailboxId: uuid("assigned_mailbox_id").references(() => mailboxes.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    jobTitle: text("job_title"),
    companyName: text("company_name"),
    companyDomain: text("company_domain"),
    website: text("website"),
    siteSnippet: text("site_snippet"),
    source: text("source").notNull().default("csv"),
    verificationStatus: text("verification_status").notNull().default("mx_ok"),
    status: text("status").notNull().default("pending"),
    leadTag: text("lead_tag"),
    classificationReason: text("classification_reason"),
    note: text("note"),
    currentStep: smallint("current_step").notNull().default(0),
    nextSendAt: ts("next_send_at"),
    lastSentAt: ts("last_sent_at"),
    repliedAt: ts("replied_at"),
    /** Set by our own reply to a lead who wrote back; a new message from them clears it. */
    answeredAt: ts("answered_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("campaign_leads_campaign_email_idx").on(t.campaignId, t.email),
    index("campaign_leads_account_idx").on(t.accountId),
    index("campaign_leads_due_idx").on(t.status, t.nextSendAt),
    check("campaign_leads_source_chk", sql`${t.source} in ('csv','osm','tavily','serper')`),
    check(
      "campaign_leads_verif_chk",
      sql`${t.verificationStatus} in ('published','mx_ok','hunter_ok','invalid')`,
    ),
    check(
      "campaign_leads_status_chk",
      sql`${t.status} in ('pending','contacted','replied','bounced','unsubscribed','completed')`,
    ),
    check(
      "campaign_leads_tag_chk",
      sql`${t.leadTag} is null or ${t.leadTag} in ('hot','interested','not_interested','ooo','unsubscribe','bounce','demo','won','lost','unqualified','call_booked')`,
    ),
  ],
).enableRLS();

/** Mirrored outbound and inbound messages for internal campaigns. */
export const outreachMessages = pgTable(
  "outreach_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => internalCampaigns.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => campaignLeads.id, { onDelete: "cascade" }),
    mailboxId: uuid("mailbox_id").references(() => mailboxes.id, { onDelete: "set null" }),
    /** Sending account's login address: still identifies it after removal nulls mailboxId. */
    mailboxEmail: text("mailbox_email"),
    direction: text("direction").notNull(),
    stepNumber: smallint("step_number"),
    messageId: text("message_id").notNull().unique(),
    inReplyTo: text("in_reply_to"),
    referencesHeader: text("references_header"),
    fromEmail: text("from_email").notNull(),
    toEmail: text("to_email").notNull(),
    subject: text("subject").notNull().default(""),
    bodyText: text("body_text").notNull().default(""),
    classification: text("classification"),
    classificationReason: text("classification_reason"),
    sentAt: ts("sent_at").notNull().defaultNow(),
  },
  (t) => [
    index("outreach_messages_lead_idx").on(t.leadId, t.sentAt),
    index("outreach_messages_account_idx").on(t.accountId, t.sentAt),
    check("outreach_messages_dir_chk", sql`${t.direction} in ('outbound','inbound')`),
  ],
).enableRLS();

/** Account-scoped do-not-contact list for the internal pipeline. */
export const suppressionEntries = pgTable(
  "suppression_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    kind: text("kind").notNull(),
    value: text("value").notNull(),
    reason: text("reason").notNull().default("manual"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("suppression_entries_unique_idx").on(t.accountId, t.kind, t.value),
    check("suppression_entries_kind_chk", sql`${t.kind} in ('email','domain')`),
    check("suppression_entries_reason_chk", sql`${t.reason} in ('manual','bounce','unsubscribe')`),
  ],
).enableRLS();
