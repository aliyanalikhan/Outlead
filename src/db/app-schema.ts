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
  updatedAt: ts("updated_at").notNull().defaultNow(),
}).enableRLS();
