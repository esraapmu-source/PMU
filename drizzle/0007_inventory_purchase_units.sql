ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "purchase_unit" text NOT NULL DEFAULT 'pcs';
--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "content_per_purchase" numeric(12,3) NOT NULL DEFAULT 1;
--> statement-breakpoint
UPDATE "inventory_items" SET "purchase_unit" = "unit" WHERE "purchase_unit" = 'pcs' AND "unit" <> 'pcs';
