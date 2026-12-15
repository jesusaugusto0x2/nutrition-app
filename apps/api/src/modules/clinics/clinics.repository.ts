import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import { clinics } from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

export interface NewClinicRow {
  name: string;
  /** IANA zone; omitted, the column default (`DEFAULT_CLINIC_TIME_ZONE`). */
  timeZone?: string;
}

@Injectable()
export class ClinicsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Returns the id of the new clinic. */
  async create(clinic: NewClinicRow, tx?: Transaction): Promise<string> {
    const [created] = await (tx ?? this.db)
      .insert(clinics)
      .values(clinic)
      .returning({ id: clinics.id });
    return created.id;
  }

  /**
   * Sets the clinic's time zone and returns it, or `null` when the clinic
   * does not exist. Callers pass the clinic of the current request only.
   */
  async updateTimeZone(
    clinicId: string,
    timeZone: string,
  ): Promise<{ timeZone: string } | null> {
    const [updated] = await this.db
      .update(clinics)
      .set({ timeZone })
      .where(eq(clinics.id, clinicId))
      .returning({ timeZone: clinics.timeZone });
    return updated ?? null;
  }
}
