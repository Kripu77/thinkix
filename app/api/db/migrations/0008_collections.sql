CREATE TABLE "collections" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"doc" "bytea" NOT NULL,
	"version" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;