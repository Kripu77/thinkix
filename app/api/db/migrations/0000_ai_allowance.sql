CREATE TABLE "ai_holds" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"usage_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usage_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"reply_id" text,
	"step" integer NOT NULL,
	"kind" text NOT NULL,
	"attempt" integer NOT NULL,
	"provider" text NOT NULL,
	"model" text,
	"input" integer NOT NULL,
	"cache_read" integer NOT NULL,
	"cache_write_5m" integer NOT NULL,
	"cache_write_1h" integer NOT NULL,
	"output" integer NOT NULL,
	"cost" bigint NOT NULL,
	"price_date" date NOT NULL,
	"outcome" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ai_ledger_request_id_step_kind_attempt_unique" UNIQUE("request_id","step","kind","attempt")
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan" text NOT NULL,
	"person_id" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"used" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_usage_person_id_plan_starts_at_unique" UNIQUE("person_id","plan","starts_at")
);
--> statement-breakpoint
ALTER TABLE "ai_holds" ADD CONSTRAINT "ai_holds_usage_id_ai_usage_id_fk" FOREIGN KEY ("usage_id") REFERENCES "public"."ai_usage"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_ledger" ADD CONSTRAINT "ai_ledger_usage_id_ai_usage_id_fk" FOREIGN KEY ("usage_id") REFERENCES "public"."ai_usage"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_holds_usage_id_index" ON "ai_holds" USING btree ("usage_id");--> statement-breakpoint
CREATE INDEX "ai_ledger_usage_id_index" ON "ai_ledger" USING btree ("usage_id");