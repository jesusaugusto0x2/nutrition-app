import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import {
  clinics,
  patientAccess,
  patients,
  portalInvitations,
  users,
} from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

export type PortalInvitationRow = typeof portalInvitations.$inferSelect;

/**
 * An invitation found by its token, with what the invitation page shows and
 * what acceptance needs. Lookups by token are not clinic-scoped: the token
 * itself is the credential, and the invitation carries its clinic.
 */
export interface InvitationByToken {
  id: string;
  patientId: string;
  clinicId: string;
  invitedEmail: string;
  inviteeType: 'self' | 'guardian';
  expiresAt: Date;
  acceptedAt: Date | null;
  cancelledAt: Date | null;
  createdByUserId: string;
  inviterName: string;
  clinicName: string;
  patientFirstName: string;
  /** A soft-deleted patient makes the link invalid. */
  patientDeleted: boolean;
  /** So does an archived one, until the patient is restored. */
  patientArchived: boolean;
}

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

  /**
   * The invitation whose token hashes to `tokenHash`, whatever its state, or
   * `null`. With `tx`, the invitation row stays locked until `tx` ends, so
   * two acceptances of one token run one after the other.
   */
  async findByTokenHash(
    tokenHash: string,
    tx?: Transaction,
  ): Promise<InvitationByToken | null> {
    const query = (tx ?? this.db)
      .select({
        id: portalInvitations.id,
        patientId: portalInvitations.patientId,
        clinicId: portalInvitations.clinicId,
        invitedEmail: portalInvitations.invitedEmail,
        inviteeType: portalInvitations.inviteeType,
        expiresAt: portalInvitations.expiresAt,
        acceptedAt: portalInvitations.acceptedAt,
        cancelledAt: portalInvitations.cancelledAt,
        createdByUserId: portalInvitations.createdByUserId,
        inviterName: users.name,
        clinicName: clinics.name,
        patientFirstName: patients.firstName,
        patientDeletedAt: patients.deletedAt,
        patientArchivedAt: patients.archivedAt,
      })
      .from(portalInvitations)
      .innerJoin(
        patients,
        and(
          eq(patients.id, portalInvitations.patientId),
          eq(patients.clinicId, portalInvitations.clinicId),
        ),
      )
      .innerJoin(clinics, eq(clinics.id, portalInvitations.clinicId))
      .innerJoin(users, eq(users.id, portalInvitations.createdByUserId))
      .where(eq(portalInvitations.tokenHash, tokenHash))
      .limit(1);
    const [row] = tx
      ? await query.for('update', { of: portalInvitations })
      : await query;
    if (!row) {
      return null;
    }
    const { patientDeletedAt, patientArchivedAt, ...rest } = row;
    return {
      ...rest,
      patientDeleted: patientDeletedAt !== null,
      patientArchived: patientArchivedAt !== null,
    };
  }

  /**
   * Marks a pending invitation accepted. `false` when it is no longer pending
   * (accepted, cancelled, replaced or expired meanwhile): the conditional
   * update is what makes a token grant once.
   */
  async markAccepted(
    invitationId: string,
    now: Date,
    tx: Transaction,
  ): Promise<boolean> {
    const rows = await tx
      .update(portalInvitations)
      .set({ acceptedAt: now })
      .where(and(eq(portalInvitations.id, invitationId), pending(now)))
      .returning({ id: portalInvitations.id });
    return rows.length > 0;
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
   * Whether the account with this email already has an active grant to this
   * patient. It looks only at this patient of this clinic, so the answer says
   * nothing about the account's other profiles or clinics. A revoked grant
   * does not count: that person can be invited again.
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
          isNull(patientAccess.revokedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }
}
