CREATE TABLE "campaign_reviews" (
	"project_id" uuid NOT NULL,
	"explee_campaign_id" integer NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone,
	CONSTRAINT "campaign_reviews_project_id_explee_campaign_id_pk" PRIMARY KEY("project_id","explee_campaign_id")
);
--> statement-breakpoint
ALTER TABLE "campaign_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "explee_projects" ADD COLUMN "review_gate" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_reviews" ADD CONSTRAINT "campaign_reviews_project_id_explee_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."explee_projects"("id") ON DELETE no action ON UPDATE no action;