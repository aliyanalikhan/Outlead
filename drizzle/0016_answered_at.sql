ALTER TABLE "campaign_leads" ADD COLUMN "answered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outreach_messages" ADD COLUMN "mailbox_email" text;