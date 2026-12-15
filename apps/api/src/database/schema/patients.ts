import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { clinics } from './clinics';
import { baseColumns, softDeleteColumn } from './columns';

export const patientSex = pgEnum('patient_sex', ['female', 'male']);

export const patients = pgTable(
  'patients',
  {
    ...baseColumns,
    clinicId: uuid()
      .notNull()
      .references(() => clinics.id),
    firstName: text().notNull(),
    lastName: text().notNull(),
    birthDate: date({ mode: 'string' }).notNull(),
    sex: patientSex().notNull(),
    phone: text(),
    address: text(),
    // When someone in the clinic last opened the profile: the home screen's
    // «Vistos recientemente». Null until the first view.
    lastViewedAt: timestamp({ withTimezone: true }),
    // When the patient was archived: hidden from the list, search, home and
    // portal, but kept whole and restorable. Not a delete (that is
    // deleted_at). Null while active.
    archivedAt: timestamp({ withTimezone: true }),
    ...softDeleteColumn,
  },
  (table) => [
    index().on(table.clinicId),
    // Target of the composite foreign key in consultations, which guarantees
    // a consultation always belongs to the same clinic as its patient.
    unique('patients_id_clinic_id_unique').on(table.id, table.clinicId),
  ],
);
