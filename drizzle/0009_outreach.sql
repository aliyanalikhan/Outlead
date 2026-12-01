CREATE TABLE "outreach_spend" (
	"project_id" uuid NOT NULL,
	"day" date NOT NULL,
	"provider_micros" bigint NOT NULL,
	CONSTRAINT "outreach_spend_project_id_day_pk" PRIMARY KEY("project_id","day")
);
--> statement-breakpoint
ALTER TABLE "outreach_spend" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "daily_budget_usd" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "hold_micros" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "budget_lowered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "stopped_for_credit" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_spend" ADD CONSTRAINT "outreach_spend_project_id_explee_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."explee_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "explee_projects_one_live_idx" ON "explee_projects" USING btree ("account_id") WHERE "explee_projects"."status" <> 'failed';--> statement-breakpoint
ALTER TABLE "explee_projects" ADD CONSTRAINT "explee_projects_budget_nonneg" CHECK ("explee_projects"."daily_budget_usd" >= 0 and "explee_projects"."hold_micros" >= 0);