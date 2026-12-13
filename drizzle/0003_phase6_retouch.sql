CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD COLUMN "retouch_of_session_id" uuid;--> statement-breakpoint
ALTER TABLE "treatment_sessions" ADD CONSTRAINT "treatment_sessions_retouch_fk" FOREIGN KEY ("retouch_of_session_id") REFERENCES "public"."treatment_sessions"("id") ON DELETE set null ON UPDATE no action;
