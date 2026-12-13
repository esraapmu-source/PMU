CREATE TYPE "public"."content_status" AS ENUM('draft', 'preview', 'published');--> statement-breakpoint
CREATE TYPE "public"."storage_kind" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TABLE "cms_objects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage" "storage_kind" NOT NULL,
	"object_key" text NOT NULL,
	"thumb_key" text,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"purpose" text DEFAULT 'other' NOT NULL,
	"exif_stripped" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_objects_byte_size_positive" CHECK ("cms_objects"."byte_size" > 0),
	CONSTRAINT "cms_objects_purpose_known" CHECK ("cms_objects"."purpose" in ('logo', 'banner', 'service', 'page', 'other'))
);
--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "is_listed" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "description_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "description_en" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "image_key" text;--> statement-breakpoint
ALTER TABLE "website_content" ADD COLUMN "excerpt" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "website_content" ADD COLUMN "status" "content_status" DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "website_content" ADD COLUMN "og_image_key" text;--> statement-breakpoint
ALTER TABLE "website_content" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cms_objects" ADD CONSTRAINT "cms_objects_created_by_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cms_objects_object_key_uidx" ON "cms_objects" USING btree ("object_key");--> statement-breakpoint
CREATE INDEX "cms_objects_storage_idx" ON "cms_objects" USING btree ("storage");--> statement-breakpoint
CREATE INDEX "website_content_status_idx" ON "website_content" USING btree ("status","is_published");