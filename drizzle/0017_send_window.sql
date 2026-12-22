ALTER TABLE "company_profiles" ADD COLUMN "postal_address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "internal_campaigns" ADD COLUMN "timezone" text DEFAULT 'America/New_York' NOT NULL;--> statement-breakpoint
ALTER TABLE "internal_campaigns" ADD COLUMN "send_start_hour" smallint DEFAULT 8 NOT NULL;--> statement-breakpoint
ALTER TABLE "internal_campaigns" ADD COLUMN "send_end_hour" smallint DEFAULT 17 NOT NULL;--> statement-breakpoint
ALTER TABLE "internal_campaigns" ADD CONSTRAINT "internal_campaigns_send_hours_chk" CHECK ("internal_campaigns"."send_start_hour" between 0 and 23 and "internal_campaigns"."send_end_hour" between 1 and 24 and "internal_campaigns"."send_start_hour" < "internal_campaigns"."send_end_hour");