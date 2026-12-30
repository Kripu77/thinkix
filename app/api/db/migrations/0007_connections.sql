CREATE TABLE "connections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"connector" text NOT NULL,
	"access" text NOT NULL,
	"account_name" text,
	"always_allowed" text[] DEFAULT '{}'::text[] NOT NULL,
	"sealed" text,
	"key_version" integer,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone NOT NULL,
	"state" text NOT NULL,
	"connected_at" timestamp with time zone NOT NULL,
	CONSTRAINT "connections_user_id_connector_unique" UNIQUE("user_id","connector")
);
--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;