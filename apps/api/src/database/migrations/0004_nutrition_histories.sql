CREATE TABLE "nutrition_histories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"patient_id" uuid NOT NULL,
	"clinic_id" uuid NOT NULL,
	"history_date" date NOT NULL,
	"weight_kg" numeric(5, 2),
	"height_m" numeric(3, 2),
	"guide" text,
	"clinical_diagnosis" text,
	"nutritional_diagnosis" text,
	"antecedents" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"other_pathologies" text[] DEFAULT '{}'::text[] NOT NULL,
	"observations" text,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "nutrition_histories" ADD CONSTRAINT "nutrition_histories_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nutrition_histories" ADD CONSTRAINT "nutrition_histories_patient_clinic_fk" FOREIGN KEY ("patient_id","clinic_id") REFERENCES "public"."patients"("id","clinic_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "nutrition_histories_patient_id_live_key" ON "nutrition_histories" USING btree ("patient_id") WHERE "nutrition_histories"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "nutrition_histories_clinic_id_index" ON "nutrition_histories" USING btree ("clinic_id");