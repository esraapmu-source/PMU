ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "unit" text NOT NULL DEFAULT 'pcs';
--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "reorder_level" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "unit_cost_piasters" integer;
--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "notes" text;
