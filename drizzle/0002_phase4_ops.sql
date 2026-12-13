CREATE TABLE "import_rows" (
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
ALTER TABLE "appointments" ADD COLUMN "public_ref" text NOT NULL DEFAULT encode(gen_random_bytes(8), 'hex');--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "slot_key" text NOT NULL DEFAULT concat('legacy-', gen_random_uuid()::text);--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "source" text DEFAULT 'guest' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "acquisition_source" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "kind" text DEFAULT 'booking' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "idempotency_key" text NOT NULL DEFAULT gen_random_uuid()::text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "buffer_before_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "buffer_after_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "retouch_after_days" integer;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN "pigment_brand" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN "pigment_color" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN "batch_number" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN "products_used" text;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN "practitioner_name" text;--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "import_rows_batch_row_uidx" ON "import_rows" USING btree ("batch_id","row_number");--> statement-breakpoint
CREATE UNIQUE INDEX "import_rows_fingerprint_uidx" ON "import_rows" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "import_rows_batch_id_idx" ON "import_rows" USING btree ("batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_public_ref_uidx" ON "appointments" USING btree ("public_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_idempotency_uidx" ON "appointments" USING btree ("idempotency_key") WHERE "appointments"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_slot_key_active_uidx" ON "appointments" USING btree ("slot_key") WHERE "appointments"."status" in ('pending_approval', 'confirmed');--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_idempotency_uidx" ON "notifications" USING btree ("idempotency_key");--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_source_known" CHECK ("appointments"."source" in ('guest', 'admin', 'waitlist', 'import'));--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_attempts_nonneg" CHECK ("notifications"."attempts" >= 0);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_duration_positive" CHECK ("services"."duration_minutes" is null or "services"."duration_minutes" >= 1);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_buffers_nonneg" CHECK ("services"."buffer_before_minutes" >= 0 and "services"."buffer_after_minutes" >= 0);