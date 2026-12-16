ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "color" text;
--> statement-breakpoint
UPDATE "services" SET "color" = '#8C4A3A' WHERE "slug" = 'microblading' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#C47B6A' WHERE "slug" = 'microblading-retouch' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#6B4C7A' WHERE "slug" = 'microshading' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#9A7AAB' WHERE "slug" = 'microshading-retouch' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#2F6F6A' WHERE "slug" = 'correction' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#4F8F88' WHERE "slug" = 'correction-retouch' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#8A7340' WHERE "slug" = 'removal-light' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#A56B2A' WHERE "slug" = 'removal-medium' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#6E4A28' WHERE "slug" = 'removal-high' AND "color" IS NULL;
--> statement-breakpoint
UPDATE "services" SET "color" = '#A33B5C' WHERE "slug" = 'lip-blush' AND "color" IS NULL;
