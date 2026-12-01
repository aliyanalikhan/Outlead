CREATE TABLE "credit_returns" (
	"adjustment_id" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"transaction_id" text NOT NULL,
	"action" text NOT NULL,
	"amount_micros" bigint NOT NULL,
	"debt_micros" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_returns_amount_nonneg" CHECK ("credit_returns"."amount_micros" >= 0)
);
--> statement-breakpoint
ALTER TABLE "credit_returns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"action" text NOT NULL,
	"amount_micros" bigint NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"captured_micros" bigint DEFAULT 0 NOT NULL,
	"provider_micros" bigint DEFAULT 0 NOT NULL,
	"absorbed_micros" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "holds_status_chk" CHECK ("holds"."status" in ('open','captured','released','expired')),
	CONSTRAINT "holds_amounts_nonneg" CHECK ("holds"."amount_micros" >= 0 and "holds"."captured_micros" >= 0 and "holds"."provider_micros" >= 0 and "holds"."absorbed_micros" >= 0)
);
--> statement-breakpoint
ALTER TABLE "holds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reconciliations" (
	"run_date" date NOT NULL,
	"account_id" uuid NOT NULL,
	"upstream_micros" bigint NOT NULL,
	"recorded_micros" bigint NOT NULL,
	"charged_micros" bigint NOT NULL,
	"absorbed_micros" bigint NOT NULL,
	"ledger_gap_micros" bigint NOT NULL,
	"held_gap_micros" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reconciliations_run_date_account_id_pk" PRIMARY KEY("run_date","account_id")
);
--> statement-breakpoint
ALTER TABLE "reconciliations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "chosen_budget_usd" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "upstream_budget_usd" integer;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "auto_manage" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "last_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outreach_spend" ADD COLUMN "charged_micros" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_spend" ADD COLUMN "absorbed_micros" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "debt_micros" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "credit_alert_level" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "credit_returns" ADD CONSTRAINT "credit_returns_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holds" ADD CONSTRAINT "holds_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliations" ADD CONSTRAINT "reconciliations_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credit_returns_transaction_idx" ON "credit_returns" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "holds_account_status_idx" ON "holds" USING btree ("account_id","status");--> statement-breakpoint
ALTER TABLE "explee_projects" ADD CONSTRAINT "explee_projects_chosen_nonneg" CHECK ("explee_projects"."chosen_budget_usd" >= 0);--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_debt_nonneg" CHECK ("wallets"."debt_micros" >= 0);--> statement-breakpoint
-- Existing budgets were the customer's own choice; the provider budget stays unknown until the next sync observes it.
UPDATE "explee_projects" SET "chosen_budget_usd" = "daily_budget_usd";
