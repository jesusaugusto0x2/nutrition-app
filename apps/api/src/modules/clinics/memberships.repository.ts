import { Inject, Injectable } from '@nestjs/common';
import type { AuthMembership, MembershipRole } from '@nutri/schemas';
import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import { clinics, memberships } from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

export type NewMembership = Pick<
  typeof memberships.$inferInsert,
  'userId' | 'clinicId' | 'role'
>;

/**
 * Data access for memberships. Lookups go by user, not by clinic: this is how
 * a request gets its clinic in the first place.
 */
@Injectable()
export class MembershipsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async create(membership: NewMembership, tx?: Transaction): Promise<void> {
    await (tx ?? this.db).insert(memberships).values(membership);
  }

  async findFirstClinicIdByUser(userId: string): Promise<string | null> {
    const [membership] = await this.db
      .select({ clinicId: memberships.clinicId })
      .from(memberships)
      .where(eq(memberships.userId, userId))
      .orderBy(asc(memberships.createdAt), asc(memberships.id))
      .limit(1);
    return membership?.clinicId ?? null;
  }

  /** The user's role in the clinic, or `null` without a membership there. */
  async findRole(
    userId: string,
    clinicId: string,
  ): Promise<MembershipRole | null> {
    const [membership] = await this.db
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(eq(memberships.userId, userId), eq(memberships.clinicId, clinicId)),
      )
      .limit(1);
    return membership?.role ?? null;
  }

  /** Oldest first, so the first one is the clinic requests run in. */
  findAllByUser(userId: string, tx?: Transaction): Promise<AuthMembership[]> {
    return (tx ?? this.db)
      .select({
        clinicId: memberships.clinicId,
        clinicName: clinics.name,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(clinics, eq(clinics.id, memberships.clinicId))
      .where(eq(memberships.userId, userId))
      .orderBy(asc(memberships.createdAt), asc(memberships.id));
  }
}
