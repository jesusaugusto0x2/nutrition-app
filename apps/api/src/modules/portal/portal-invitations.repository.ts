import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import {
  patientAccess,
  patients,
  portalInvitations,
  users,
} from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

export type PortalInvitationRow = typeof portalInvitations.$inferSelect;

export type NewPortalInvitation = Pick<
  typeof portalInvitations.$inferInsert,
  | 'patientId'
  | 'invitedEmail'
  | 'inviteeType'
  | 'tokenHash'
  | 'sentAt'
  | 'expiresAt'
  | 'createdByUserId'
>;

export interface IssuedToken {
  tokenHash: string;
  sentAt: Date;
  expiresAt: Date;
}

/** Neither accepted nor cancelled. It may still have expired. */
const open = and(
  isNull(portalInvitations.acceptedAt),
  isNull(portalInvitations.cancelledAt),
);

/** Open and still ahead of its expiry: the only invitations that work. */
function pending(now: Date) {
  return and(open, gt(portalInvitations.expiresAt, now));
}

/**
 * Data access for portal invitations. Every method takes `clinicId`: an
 * invitation of another clinic behaves exactly like a missing one. The token
 * itself is never stored, only its hash.
 */
@Injectable()
export class PortalInvitationsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findPending(
    clinicId: string,
    patientId: string,
    now: Date,
  ): Promise<PortalInvitationRow | null> {
    const [row] = await this.db
      .select()
      .from(portalInvitations)
      .where(
        and(
          eq(portalInvitations.clinicId, clinicId),
          eq(portalInvitations.patientId, patientId),
          pending(now),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * Closes the patient's open invitation if it already expired, so the
   * one-open-per-patient index lets a new one in. Recorded as cancelled: an
   * expired link stays expired whatever the column says.
   */
  async closeExpired(
    clinicId: string,
    patientId: string,
    now: Date,
    tx?: Transaction,
  ): Promise<void> {
    await (tx ?? this.db)
      .update(portalInvitations)
      .set({ cancelledAt: now })
      .where(
        and(
          eq(portalInvitations.clinicId, clinicId),
          eq(portalInvitations.patientId, patientId),
          open,
          lte(portalInvitations.expiresAt, now),
        ),
      );
  }

  /**
   * Inserts the invitation, or returns `null` when the patient already has an
   * open one (the partial unique index decides, so concurrent requests are
   * safe).
   */
  async create(
    clinicId: string,
    invitation: NewPortalInvitation,
    tx?: Transaction,
  ): Promise<PortalInvitationRow | null> {
    const [row] = await (tx ?? this.db)
      .insert(portalInvitations)
      .values({ ...invitation, clinicId })
      .onConflictDoNothing()
      .returning();
    return row ?? null;
  }

  /**
   * Gives a pending invitation a new token and expiry: the previous link
   * stops working because its hash is gone.
   */
  async replaceToken(
    clinicId: string,
    patientId: string,
    invitationId: string,
    token: IssuedToken,
    now: Date,
  ): Promise<PortalInvitationRow | null> {
    const [row] = await this.db
      .update(portalInvitations)
      .set(token)
      .where(
        and(
          eq(portalInvitations.id, invitationId),
          eq(portalInvitations.clinicId, clinicId),
          eq(portalInvitations.patientId, patientId),
          pending(now),
        ),
      )
      .returning();
    return row ?? null;
  }

  /** Cancels a pending invitation. `false` when there is none to cancel. */
  async cancel(
    clinicId: string,
    patientId: string,
    invitationId: string,
    now: Date,
  ): Promise<boolean> {
    const rows = await this.db
      .update(portalInvitations)
      .set({ cancelledAt: now })
      .where(
        and(
          eq(portalInvitations.id, invitationId),
          eq(portalInvitations.clinicId, clinicId),
          eq(portalInvitations.patientId, patientId),
          pending(now),
        ),
      )
      .returning({ id: portalInvitations.id });
    return rows.length > 0;
  }

  /**
   * Whether the account with this email already has a grant to this patient.
   * It looks only at this patient of this clinic, so the answer says nothing
   * about the account's other profiles or clinics.
   *
   * TODO(portal): #94 adds `patient_access.revoked_at` in parallel; whichever
   * of #91/#94 merges second must add `isNull(patientAccess.revokedAt)` here,
   * so a revoked person can be invited again.
   */
  async hasAccess(
    clinicId: string,
    patientId: string,
    email: string,
    tx?: Transaction,
  ): Promise<boolean> {
    const rows = await (tx ?? this.db)
      .select({ id: patientAccess.id })
      .from(patientAccess)
      .innerJoin(users, eq(users.id, patientAccess.userId))
      .innerJoin(patients, eq(patients.id, patientAccess.patientId))
      .where(
        and(
          eq(patientAccess.patientId, patientId),
          eq(patients.clinicId, clinicId),
          eq(users.email, email),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }
}
