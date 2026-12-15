import { Inject, Injectable } from '@nestjs/common';
import type { AuthPatientAccess, PortalProfile } from '@nutri/schemas';
import { and, asc, eq, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import { clinics, patientAccess, patients, users } from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

/** An active grant, with the clinic its patient belongs to. */
export interface PortalGrant {
  accessId: string;
  patientId: string;
  clinicId: string;
}

/** A grant created by accepting an invitation. */
export interface NewGrant {
  userId: string;
  patientId: string;
  relationship: 'self' | 'guardian';
  invitedByUserId: string;
}

/** An active grant as the clinic lists it on the patient's profile. */
export interface PatientAccessRow {
  id: string;
  name: string;
  email: string;
  relationship: 'self' | 'guardian';
  createdAt: Date;
  lastAccessedAt: Date | null;
}

const inviter = alias(users, 'inviter');

// A grant counts only while it is not revoked and its patient is not
// soft-deleted. The clinic's list of a patient's grants uses this condition.
const isActive = and(
  isNull(patientAccess.revokedAt),
  isNull(patients.deletedAt),
);

// What the portal serves: active grants whose patient is not archived
// either. Archiving keeps the grant, so restoring brings the profile back
// without a new invitation; meanwhile the portal treats the patient as
// missing.
const isVisibleInPortal = and(isActive, isNull(patients.archivedAt));

/**
 * Data access for portal grants. Portal lookups go by user, not by clinic: a
 * guardian can have patients in several clinics. Clinic lookups go by clinic
 * and patient, like every other clinical query.
 */
@Injectable()
export class PatientAccessRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** The user's active grants of patients not archived, oldest first. */
  findGrantsByUser(userId: string): Promise<PortalGrant[]> {
    return this.db
      .select({
        accessId: patientAccess.id,
        patientId: patientAccess.patientId,
        clinicId: patients.clinicId,
      })
      .from(patientAccess)
      .innerJoin(patients, eq(patients.id, patientAccess.patientId))
      .where(and(eq(patientAccess.userId, userId), isVisibleInPortal))
      .orderBy(asc(patientAccess.createdAt), asc(patientAccess.id));
  }

  findAllByUser(
    userId: string,
    tx?: Transaction,
  ): Promise<AuthPatientAccess[]> {
    return (tx ?? this.db)
      .select({
        patientId: patientAccess.patientId,
        firstName: patients.firstName,
        lastName: patients.lastName,
        relationship: patientAccess.relationship,
      })
      .from(patientAccess)
      .innerJoin(patients, eq(patients.id, patientAccess.patientId))
      .where(and(eq(patientAccess.userId, userId), isVisibleInPortal))
      .orderBy(asc(patientAccess.createdAt), asc(patientAccess.id));
  }

  /**
   * Grants the user access to the patient, from an accepted invitation. The
   * pair (user, patient) is unique, so a revoked grant is reactivated (its
   * «Activo desde» restarts now) instead of inserting a second row, and an
   * active grant is left as it is.
   */
  async grant(grant: NewGrant, now: Date, tx: Transaction): Promise<void> {
    await tx
      .insert(patientAccess)
      .values({ ...grant, createdAt: now })
      .onConflictDoUpdate({
        target: [patientAccess.userId, patientAccess.patientId],
        set: {
          relationship: grant.relationship,
          invitedByUserId: grant.invitedByUserId,
          revokedAt: null,
          lastAccessedAt: null,
          createdAt: now,
        },
        setWhere: isNotNull(patientAccess.revokedAt),
      });
  }

  /** Whether the user ever had a grant, active or not. */
  async hasAnyGrant(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: patientAccess.id })
      .from(patientAccess)
      .where(eq(patientAccess.userId, userId))
      .limit(1);
    return row !== undefined;
  }

  /** The user's portal profiles (see `findGrantsByUser`), oldest first. */
  findProfilesByUser(userId: string): Promise<PortalProfile[]> {
    return this.db
      .select({
        patientId: patientAccess.patientId,
        firstName: patients.firstName,
        lastName: patients.lastName,
        birthDate: patients.birthDate,
        relationship: patientAccess.relationship,
        clinicName: clinics.name,
        timeZone: clinics.timeZone,
        invitedByName: inviter.name,
      })
      .from(patientAccess)
      .innerJoin(patients, eq(patients.id, patientAccess.patientId))
      .innerJoin(clinics, eq(clinics.id, patients.clinicId))
      .leftJoin(inviter, eq(inviter.id, patientAccess.invitedByUserId))
      .where(and(eq(patientAccess.userId, userId), isVisibleInPortal))
      .orderBy(asc(patientAccess.createdAt), asc(patientAccess.id));
  }

  /**
   * Records that the grantee opened the profile, at most once per
   * `notBefore` window so reads do not turn into a write each time.
   */
  async touchLastAccessed(
    accessId: string,
    now: Date,
    notBefore: Date,
  ): Promise<void> {
    await this.db
      .update(patientAccess)
      .set({ lastAccessedAt: now })
      .where(
        and(
          eq(patientAccess.id, accessId),
          or(
            isNull(patientAccess.lastAccessedAt),
            lt(patientAccess.lastAccessedAt, notBefore),
          ),
        ),
      );
  }

  /** The patient's active grants with who holds them, oldest first. */
  findActiveByPatient(
    clinicId: string,
    patientId: string,
  ): Promise<PatientAccessRow[]> {
    return this.db
      .select({
        id: patientAccess.id,
        name: users.name,
        email: users.email,
        relationship: patientAccess.relationship,
        createdAt: patientAccess.createdAt,
        lastAccessedAt: patientAccess.lastAccessedAt,
      })
      .from(patientAccess)
      .innerJoin(patients, eq(patients.id, patientAccess.patientId))
      .innerJoin(users, eq(users.id, patientAccess.userId))
      .where(
        and(
          eq(patients.clinicId, clinicId),
          eq(patientAccess.patientId, patientId),
          isActive,
        ),
      )
      .orderBy(asc(patientAccess.createdAt), asc(patientAccess.id));
  }

  /**
   * Revokes an active grant of the clinic's patient. Returns false when there
   * is none: unknown, already revoked, or another clinic's.
   */
  async revoke(
    clinicId: string,
    patientId: string,
    accessId: string,
    now: Date,
  ): Promise<boolean> {
    const rows = await this.db
      .update(patientAccess)
      .set({ revokedAt: now })
      .where(
        and(
          eq(patientAccess.id, accessId),
          eq(patientAccess.patientId, patientId),
          isNull(patientAccess.revokedAt),
          inArray(
            patientAccess.patientId,
            this.db
              .select({ id: patients.id })
              .from(patients)
              .where(
                and(
                  eq(patients.clinicId, clinicId),
                  isNull(patients.deletedAt),
                ),
              ),
          ),
        ),
      )
      .returning({ id: patientAccess.id });
    return rows.length > 0;
  }
}
