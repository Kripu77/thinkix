CREATE FUNCTION "refuse_ledger_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'ai_ledger rows are never changed. Add a new row instead.';
END
$$;
--> statement-breakpoint
CREATE TRIGGER "ai_ledger_is_append_only" BEFORE UPDATE OR DELETE OR TRUNCATE ON "ai_ledger"
FOR EACH STATEMENT EXECUTE FUNCTION "refuse_ledger_change"();
