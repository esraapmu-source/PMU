ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "lot_id" uuid;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "expense_id" uuid;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "invoice_key" text;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "invoice_content_type" text;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "reversed_at" timestamp with time zone;
