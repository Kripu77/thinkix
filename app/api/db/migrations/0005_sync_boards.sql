CREATE TABLE "boards" (
	"owner_id" text NOT NULL,
	"id" text NOT NULL,
	"doc_id" uuid NOT NULL,
	"doc" "bytea",
	"name" text NOT NULL,
	"version" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "boards_owner_id_id_pk" PRIMARY KEY("owner_id","id")
);
--> statement-breakpoint
ALTER TABLE "boards" ADD CONSTRAINT "boards_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;