DROP INDEX IF EXISTS "waitlist_active_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "waitlist_active_uidx" ON "waitlist" USING btree ("customer_id","service_id","preferred_window") WHERE "waitlist"."status" = 'waiting';
