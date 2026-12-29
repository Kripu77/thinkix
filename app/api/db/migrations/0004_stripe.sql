CREATE TABLE "checkouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"price_id" text NOT NULL,
	"return_to" text NOT NULL,
	"session_id" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stripe_customers" (
	"user_id" text PRIMARY KEY NOT NULL,
	"customer_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "paid_until" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "plans_user_id_index" ON "plans" USING btree ("user_id");