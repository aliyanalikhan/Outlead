CREATE TABLE "campaign_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"assigned_mailbox_id" uuid,
	"email" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"job_title" text,
	"company_name" text,
	"company_domain" text,
	"website" text,
	"site_snippet" text,
	"source" text DEFAULT 'csv' NOT NULL,
	"verification_status" text DEFAULT 'mx_ok' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"lead_tag" text,
	"classification_reason" text,
	"note" text,
	"current_step" smallint DEFAULT 0 NOT NULL,
	"next_send_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone,
	"replied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_leads_source_chk" CHECK ("campaign_leads"."source" in ('csv','osm','tavily','serper')),
	CONSTRAINT "campaign_leads_verif_chk" CHECK ("campaign_leads"."verification_status" in ('published','mx_ok','hunter_ok','invalid')),
	CONSTRAINT "campaign_leads_status_chk" CHECK ("campaign_leads"."status" in ('pending','contacted','replied','bounced','unsubscribed','completed')),
	CONSTRAINT "campaign_leads_tag_chk" CHECK ("campaign_leads"."lead_tag" is null or "campaign_leads"."lead_tag" in ('hot','interested','not_interested','ooo','unsubscribe','bounce','demo','won','lost','unqualified','call_booked'))
);
--> statement-breakpoint
ALTER TABLE "campaign_leads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "campaign_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"step_number" smallint NOT NULL,
	"delay_days" integer DEFAULT 0 NOT NULL,
	"subject_template" text DEFAULT '' NOT NULL,
	"body_template" text DEFAULT '' NOT NULL,
	"use_ai_personalization" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_steps_number_chk" CHECK ("campaign_steps"."step_number" >= 1),
	CONSTRAINT "campaign_steps_delay_nonneg" CHECK ("campaign_steps"."delay_days" >= 0)
);
--> statement-breakpoint
ALTER TABLE "campaign_steps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "internal_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"name" text NOT NULL,
	"offer" text DEFAULT '' NOT NULL,
	"targeting_brief" text DEFAULT '' NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"daily_limit" integer DEFAULT 75 NOT NULL,
	"send_days" jsonb DEFAULT '["mon","tue","wed","thu","fri"]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "internal_campaigns_status_chk" CHECK ("internal_campaigns"."status" in ('draft','active','paused','archived')),
	CONSTRAINT "internal_campaigns_daily_limit_chk" CHECK ("internal_campaigns"."daily_limit" >= 0)
);
--> statement-breakpoint
ALTER TABLE "internal_campaigns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "mailboxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"email" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"smtp_host" text DEFAULT 'smtp.gmail.com' NOT NULL,
	"smtp_port" integer DEFAULT 587 NOT NULL,
	"imap_host" text DEFAULT 'imap.gmail.com' NOT NULL,
	"imap_port" integer DEFAULT 993 NOT NULL,
	"app_password_enc" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"last_error" text,
	"daily_cap" integer DEFAULT 25 NOT NULL,
	"warmup_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_today" integer DEFAULT 0 NOT NULL,
	"sent_today_date" date,
	"last_sent_at" timestamp with time zone,
	"last_imap_uid" integer DEFAULT 0 NOT NULL,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mailboxes_status_chk" CHECK ("mailboxes"."status" in ('active','paused','error')),
	CONSTRAINT "mailboxes_daily_cap_chk" CHECK ("mailboxes"."daily_cap" between 1 and 100),
	CONSTRAINT "mailboxes_sent_today_nonneg" CHECK ("mailboxes"."sent_today" >= 0)
);
--> statement-breakpoint
ALTER TABLE "mailboxes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "outreach_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"lead_id" uuid NOT NULL,
	"mailbox_id" uuid,
	"direction" text NOT NULL,
	"step_number" smallint,
	"message_id" text NOT NULL,
	"in_reply_to" text,
	"references_header" text,
	"from_email" text NOT NULL,
	"to_email" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body_text" text DEFAULT '' NOT NULL,
	"classification" text,
	"classification_reason" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outreach_messages_message_id_unique" UNIQUE("message_id"),
	CONSTRAINT "outreach_messages_dir_chk" CHECK ("outreach_messages"."direction" in ('outbound','inbound'))
);
--> statement-breakpoint
ALTER TABLE "outreach_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "suppression_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"reason" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "suppression_entries_kind_chk" CHECK ("suppression_entries"."kind" in ('email','domain')),
	CONSTRAINT "suppression_entries_reason_chk" CHECK ("suppression_entries"."reason" in ('manual','bounce','unsubscribe'))
);
--> statement-breakpoint
ALTER TABLE "suppression_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "campaign_leads" ADD CONSTRAINT "campaign_leads_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_leads" ADD CONSTRAINT "campaign_leads_campaign_id_internal_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."internal_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_leads" ADD CONSTRAINT "campaign_leads_assigned_mailbox_id_mailboxes_id_fk" FOREIGN KEY ("assigned_mailbox_id") REFERENCES "public"."mailboxes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_steps" ADD CONSTRAINT "campaign_steps_campaign_id_internal_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."internal_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal_campaigns" ADD CONSTRAINT "internal_campaigns_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mailboxes" ADD CONSTRAINT "mailboxes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_messages" ADD CONSTRAINT "outreach_messages_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_messages" ADD CONSTRAINT "outreach_messages_campaign_id_internal_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."internal_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_messages" ADD CONSTRAINT "outreach_messages_lead_id_campaign_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."campaign_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_messages" ADD CONSTRAINT "outreach_messages_mailbox_id_mailboxes_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "public"."mailboxes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppression_entries" ADD CONSTRAINT "suppression_entries_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_leads_campaign_email_idx" ON "campaign_leads" USING btree ("campaign_id","email");--> statement-breakpoint
CREATE INDEX "campaign_leads_account_idx" ON "campaign_leads" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "campaign_leads_due_idx" ON "campaign_leads" USING btree ("status","next_send_at");--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_steps_campaign_step_idx" ON "campaign_steps" USING btree ("campaign_id","step_number");--> statement-breakpoint
CREATE INDEX "internal_campaigns_account_idx" ON "internal_campaigns" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mailboxes_account_email_idx" ON "mailboxes" USING btree ("account_id","email");--> statement-breakpoint
CREATE INDEX "mailboxes_account_idx" ON "mailboxes" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "outreach_messages_lead_idx" ON "outreach_messages" USING btree ("lead_id","sent_at");--> statement-breakpoint
CREATE INDEX "outreach_messages_account_idx" ON "outreach_messages" USING btree ("account_id","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "suppression_entries_unique_idx" ON "suppression_entries" USING btree ("account_id","kind","value");