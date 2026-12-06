ALTER TABLE "patient_access" ADD COLUMN "invited_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "patient_access" ADD COLUMN "revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "patient_access" ADD COLUMN "last_accessed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;