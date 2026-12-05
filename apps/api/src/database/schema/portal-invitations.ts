import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { clinics } from './clinics';
import { baseColumns } from './columns';
import { patientAccessRelationship } from './patient-access';
import { patients } from './patients';
import { users } from './users';

// An invitation for a patient or a guardian to see a patient's progress in
// the portal (docs/portal.md). «Pending» is derived, not stored: neither
// accepted nor cancelled, and `expires_at` still ahead. Only the SHA-256 hash
// of the link's token is stored, like every one-time auth token.
export const portalInvitations = pgTable(
  'portal_invitations',
  {
    ...baseColumns,
    patientId: uuid().notNull(),
    clinicId: uuid()
      .notNull()
      .references(() => clinics.id),
    // Stored normalized with `normalizeEmail` from @nutri/schemas.
    invitedEmail: text().notNull(),
    // The grant the invitation creates: the patient themself or a guardian.
    inviteeType: patientAccessRelationship().notNull(),
    tokenHash: text().notNull(),
    // When the current link was issued: creation or the latest resend.
    sentAt: timestamp({ withTimezone: true }).notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    acceptedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    createdByUserId: uuid()
      .notNull()
      .references(() => users.id),
  },
  (table) => [
    // Composite key: the patient must belong to the invitation's clinic.
    foreignKey({
      columns: [table.patientId, table.clinicId],
      foreignColumns: [patients.id, patients.clinicId],
    }),
    // At most one open invitation per patient. An open one that expired is
    // closed (cancelled) before a new one is created.
    uniqueIndex('portal_invitations_one_open_per_patient')
      .on(table.patientId)
      .where(sql`${table.acceptedAt} is null and ${table.cancelledAt} is null`),
    unique('portal_invitations_token_hash_unique').on(table.tokenHash),
    index().on(table.clinicId),
    check(
      'portal_invitations_invited_email_normalized_check',
      sql`${table.invitedEmail} = lower(btrim(${table.invitedEmail}))`,
    ),
    check(
      'portal_invitations_single_outcome_check',
      sql`${table.acceptedAt} is null or ${table.cancelledAt} is null`,
    ),
  ],
);
