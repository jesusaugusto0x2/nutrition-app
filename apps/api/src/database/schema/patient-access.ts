import {
  index,
  pgEnum,
  pgTable,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { baseColumns } from './columns';
import { patients } from './patients';
import { users } from './users';

export const patientAccessRelationship = pgEnum('patient_access_relationship', [
  'self',
  'guardian',
]);

// Grants a portal user read-only access to a patient: the patient themself or
// a guardian (for minors). Each grant is one portal «profile». A revoked grant
// keeps its row (`revoked_at`) for the record; every lookup filters it out.
export const patientAccess = pgTable(
  'patient_access',
  {
    ...baseColumns,
    userId: uuid()
      .notNull()
      .references(() => users.id),
    patientId: uuid()
      .notNull()
      .references(() => patients.id),
    relationship: patientAccessRelationship().notNull(),
    // Who sent the invitation that created the grant, shown as «Tu
    // nutricionista». Null for grants created before invitations existed.
    invitedByUserId: uuid().references(() => users.id),
    revokedAt: timestamp({ withTimezone: true }),
    // Last time the grantee opened this profile, per grant so a clinic never
    // sees activity from another clinic's profile.
    lastAccessedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    unique('patient_access_user_id_patient_id_unique').on(
      table.userId,
      table.patientId,
    ),
    index().on(table.patientId),
  ],
);
