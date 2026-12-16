ALTER TABLE "inventory_items" ALTER COLUMN "quantity_on_hand" TYPE numeric(12,3) USING "quantity_on_hand"::numeric;
--> statement-breakpoint
ALTER TABLE "inventory_items" ALTER COLUMN "reorder_level" TYPE numeric(12,3) USING "reorder_level"::numeric;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ALTER COLUMN "quantity_delta" TYPE numeric(12,3) USING "quantity_delta"::numeric;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "cost_piasters" integer;
--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "appointment_id" uuid;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity_remaining" numeric(12,3) NOT NULL,
	"unit_cost_piasters" integer NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_lots_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE cascade,
	CONSTRAINT "inventory_lots_qty_nonneg" CHECK ("quantity_remaining" >= 0),
	CONSTRAINT "inventory_lots_cost_nonneg" CHECK ("unit_cost_piasters" >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "inventory_lots_item_id_idx" ON "inventory_lots" ("item_id", "received_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inventory_price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"unit_cost_piasters" integer NOT NULL,
	"effective_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_price_history_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "inventory_price_history_item_id_idx" ON "inventory_price_history" ("item_id", "effective_at");
--> statement-breakpoint
INSERT INTO "inventory_lots" ("item_id", "quantity_remaining", "unit_cost_piasters")
SELECT "id", "quantity_on_hand", COALESCE("unit_cost_piasters", 0)
FROM "inventory_items"
WHERE "quantity_on_hand" > 0
	AND NOT EXISTS (
		SELECT 1 FROM "inventory_lots" WHERE "inventory_lots"."item_id" = "inventory_items"."id"
	);
--> statement-breakpoint
INSERT INTO "inventory_price_history" ("item_id", "unit_cost_piasters")
SELECT "id", "unit_cost_piasters"
FROM "inventory_items"
WHERE "unit_cost_piasters" IS NOT NULL
	AND NOT EXISTS (
		SELECT 1 FROM "inventory_price_history" WHERE "inventory_price_history"."item_id" = "inventory_items"."id"
	);
