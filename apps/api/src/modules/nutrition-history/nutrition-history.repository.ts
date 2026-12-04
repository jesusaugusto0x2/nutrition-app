import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import {
  nutritionHistories,
  type StoredAntecedents,
} from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

export type NutritionHistoryRow = typeof nutritionHistories.$inferSelect;

/** Every editable column of a history; saving replaces all of them. */
export interface NutritionHistoryValues {
  historyDate: string;
  weightKg: number | null;
  heightM: number | null;
  guide: string | null;
  clinicalDiagnosis: string | null;
  nutritionalDiagnosis: string | null;
  antecedents: StoredAntecedents;
  otherPathologies: string[];
  observations: string | null;
}

/**
 * Data access for nutrition histories. Every query is scoped to a clinic
 * and excludes soft-deleted rows.
 */
@Injectable()
export class NutritionHistoryRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findByPatient(
    clinicId: string,
    patientId: string,
  ): Promise<NutritionHistoryRow | undefined> {
    const [row] = await this.db
      .select()
      .from(nutritionHistories)
      .where(
        and(
          eq(nutritionHistories.clinicId, clinicId),
          eq(nutritionHistories.patientId, patientId),
          isNull(nutritionHistories.deletedAt),
        ),
      );
    return row;
  }

  /**
   * Creates the patient's history or replaces the live one, in a single
   * statement so two concurrent saves cannot create two histories (the
   * partial unique index on `patient_id` decides). A patient from another
   * clinic is never written: the composite foreign key rejects the insert,
   * and `setWhere` skips the update (the result is then undefined).
   */
  async upsert(
    clinicId: string,
    patientId: string,
    values: NutritionHistoryValues,
    tx?: Transaction,
  ): Promise<NutritionHistoryRow | undefined> {
    const [row] = await (tx ?? this.db)
      .insert(nutritionHistories)
      .values({ ...values, clinicId, patientId })
      .onConflictDoUpdate({
        target: nutritionHistories.patientId,
        targetWhere: isNull(nutritionHistories.deletedAt),
        set: { ...values, updatedAt: new Date() },
        setWhere: eq(nutritionHistories.clinicId, clinicId),
      })
      .returning();
    return row;
  }
}
