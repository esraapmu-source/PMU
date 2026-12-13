CREATE EXTENSION IF NOT EXISTS pgcrypto;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "import_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"status" text DEFAULT 'preview' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "public_ref" text NOT NULL DEFAULT substring(replace(gen_random_uuid()::text, '-', ''), 1, 16);--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "slot_key" text NOT NULL DEFAULT concat('legacy-', gen_random_uuid()::text);--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "source" text DEFAULT 'guest' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "acquisition_source" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'booking' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "idempotency_key" text NOT NULL DEFAULT gen_random_uuid()::text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "last_error" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "buffer_before_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "buffer_after_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "retouch_after_days" integer;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN IF NOT EXISTS "pigment_brand" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN IF NOT EXISTS "pigment_color" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN IF NOT EXISTS "batch_number" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN IF NOT EXISTS "products_used" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN IF NOT EXISTS "practitioner_name" text;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "import_rows_batch_row_uidx" ON "import_rows" USING btree ("batch_id","row_number");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "import_rows_fingerprint_uidx" ON "import_rows" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "import_rows_batch_id_idx" ON "import_rows" USING btree ("batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "appointments_public_ref_uidx" ON "appointments" USING btree ("public_ref");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "appointments_idempotency_uidx" ON "appointments" USING btree ("idempotency_key") WHERE "appointments"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "appointments_slot_key_active_uidx" ON "appointments" USING btree ("slot_key") WHERE "appointments"."status" in ('pending_approval', 'confirmed');--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notifications_idempotency_uidx" ON "notifications" USING btree ("idempotency_key");--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "appointments" ADD CONSTRAINT "appointments_source_known" CHECK ("appointments"."source" in ('guest', 'admin', 'waitlist', 'import'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "notifications" ADD CONSTRAINT "notifications_attempts_nonneg" CHECK ("notifications"."attempts" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "services" ADD CONSTRAINT "services_duration_positive" CHECK ("services"."duration_minutes" is null or "services"."duration_minutes" >= 1);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "services" ADD CONSTRAINT "services_buffers_nonneg" CHECK ("services"."buffer_before_minutes" >= 0 and "services"."buffer_after_minutes" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
