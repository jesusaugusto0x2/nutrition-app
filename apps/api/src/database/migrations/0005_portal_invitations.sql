CREATE TABLE "portal_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"patient_id" uuid NOT NULL,
	"clinic_id" uuid NOT NULL,
	"invited_email" text NOT NULL,
	"invitee_type" "patient_access_relationship" NOT NULL,
	"token_hash" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "portal_invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "portal_invitations_invited_email_normalized_check" CHECK ("portal_invitations"."invited_email" = lower(btrim("portal_invitations"."invited_email"))),
	CONSTRAINT "portal_invitations_single_outcome_check" CHECK ("portal_invitations"."accepted_at" is null or "portal_invitations"."cancelled_at" is null)
);
--> statement-breakpoint
ALTER TABLE "portal_invitations" ADD CONSTRAINT "portal_invitations_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_invitations" ADD CONSTRAINT "portal_invitations_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_invitations" ADD CONSTRAINT "portal_invitations_patient_id_clinic_id_patients_id_clinic_id_fk" FOREIGN KEY ("patient_id","clinic_id") REFERENCES "public"."patients"("id","clinic_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "portal_invitations_one_open_per_patient" ON "portal_invitations" USING btree ("patient_id") WHERE "portal_invitations"."accepted_at" is null and "portal_invitations"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "portal_invitations_clinic_id_index" ON "portal_invitations" USING btree ("clinic_id");