import type { AntecedentAnswer, AntecedentKey } from '@nutri/schemas';
import { sql } from 'drizzle-orm';
import {
  date,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { clinics } from './clinics';
import { baseColumns, softDeleteColumn } from './columns';
import { patients } from './patients';

/** Stored antecedent answers: only yes/no; a missing key is unanswered. */
export type StoredAntecedents = Partial<
  Record<AntecedentKey, Exclude<AntecedentAnswer, 'unanswered'>>
>;

/**
 * One editable nutrition history per patient (§9.3), without versions.
 * BMI is not stored: it is computed from the initial weight and height.
 */
export const nutritionHistories = pgTable(
  'nutrition_histories',
  {
    ...baseColumns,
    patientId: uuid().notNull(),
    clinicId: uuid()
      .notNull()
      .references(() => clinics.id),
    historyDate: date({ mode: 'string' }).notNull(),
    weightKg: numeric({ precision: 5, scale: 2, mode: 'number' }),
    heightM: numeric({ precision: 3, scale: 2, mode: 'number' }),
    guide: text(),
    clinicalDiagnosis: text(),
    nutritionalDiagnosis: text(),
    antecedents: jsonb().$type<StoredAntecedents>().notNull().default({}),
    otherPathologies: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    observations: text(),
    ...softDeleteColumn,
  },
  (table) => [
    // Composite key: the patient must belong to the history's clinic. Named
    // explicitly: the generated name is longer than Postgres's 63 bytes.
    foreignKey({
      name: 'nutrition_histories_patient_clinic_fk',
      columns: [table.patientId, table.clinicId],
      foreignColumns: [patients.id, patients.clinicId],
    }),
    // One live history per patient; the upsert targets this index.
    uniqueIndex('nutrition_histories_patient_id_live_key')
      .on(table.patientId)
      .where(sql`${table.deletedAt} is null`),
    index().on(table.clinicId),
  ],
);
