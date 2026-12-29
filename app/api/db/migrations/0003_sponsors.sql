CREATE TABLE "plans" (
	"source" text NOT NULL,
	"owner_id" text NOT NULL,
	"state" text NOT NULL,
	"pro_since" timestamp with time zone,
	"ends_at" timestamp with time zone,
	CONSTRAINT "plans_source_owner_id_pk" PRIMARY KEY("source","owner_id")
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" text PRIMARY KEY NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
