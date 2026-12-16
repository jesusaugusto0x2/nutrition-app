import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateConsultationInput,
  UpdateConsultationInput,
} from '@nutri/schemas';
import { and, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { consultationOrder } from '../../database/consultation-order';
import { DATABASE } from '../../database/database.tokens';
import { consultations, patients } from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';

export type ConsultationRow = typeof consultations.$inferSelect & {
  /** Whether it is the patient's oldest non-deleted consultation. */
  isFirst: boolean;
};

export type DayConsultationRow = {
  id: string;
  time: string | null;
  isFirst: boolean;
  weightKg: number;
  previousWeightKg: number | null;
  patient: Pick<
    typeof patients.$inferSelect,
    'id' | 'firstName' | 'lastName' | 'birthDate' | 'sex'
  >;
};

/**
 * Data access for consultations. Every query is scoped to a clinic and
 * excludes soft-deleted rows.
 */
@Injectable()
export class ConsultationsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Most recent first (`consultationOrder`). */
  findByPatient(
    clinicId: string,
    patientId: string,
  ): Promise<ConsultationRow[]> {
    return this.db
      .select(withIsFirst())
      .from(consultations)
      .where(
        and(
          eq(consultations.clinicId, clinicId),
          eq(consultations.patientId, patientId),
          isNull(consultations.deletedAt),
        ),
      )
      .orderBy(sql`${consultationOrder('consultations')} desc`);
  }

  /**
   * The clinic's consultations on one calendar date by hour, then those
   * without one in the order they were registered, each with the weight of
   * the same patient's previous consultation. Consultations of deleted or archived patients do not
   * count.
   */
  async findOnDate(
    clinicId: string,
    date: string,
  ): Promise<DayConsultationRow[]> {
    // The correlation names the table on purpose: drizzle renders an
    // interpolated column unqualified, which the subquery would resolve
    // against its own alias.
    const previousWeightKg = sql<number | null>`(
      select p.weight_kg::float8 from ${consultations} p
      where p.patient_id = consultations.patient_id
        and p.clinic_id = consultations.clinic_id
        and p.deleted_at is null
        and ${consultationOrder('p')} < ${consultationOrder('consultations')}
      order by ${consultationOrder('p')} desc
      limit 1
    )`;
    return this.db
      .select({
        id: consultations.id,
        time: consultations.time,
        isFirst: isFirst(),
        weightKg: consultations.weightKg,
        previousWeightKg,
        patient: {
          id: patients.id,
          firstName: patients.firstName,
          lastName: patients.lastName,
          birthDate: patients.birthDate,
          sex: patients.sex,
        },
      })
      .from(consultations)
      .innerJoin(
        patients,
        and(
          eq(patients.id, consultations.patientId),
          eq(patients.clinicId, consultations.clinicId),
        ),
      )
      .where(
        and(
          eq(consultations.clinicId, clinicId),
          eq(consultations.date, date),
          isNull(consultations.deletedAt),
          isNull(patients.deletedAt),
          isNull(patients.archivedAt),
        ),
      )
      .orderBy(sql`${consultationOrder('consultations')} asc`);
  }

  async create(
    clinicId: string,
    patientId: string,
    input: CreateConsultationInput,
  ): Promise<ConsultationRow> {
    const [row] = await this.db
      .insert(consultations)
      .values({ ...input, clinicId, patientId })
      .returning(withIsFirst());
    return row;
  }

  /**
   * Edits a consultation, replacing every editable field: an optional
   * field the update omits (the hour included) is cleared, not kept. Returns undefined
   * when it does not exist, is soft-deleted or belongs to another clinic,
   * so ids cannot be probed.
   */
  async update(
    clinicId: string,
    patientId: string,
    consultationId: string,
    input: UpdateConsultationInput,
    tx?: Transaction,
  ): Promise<ConsultationRow | undefined> {
    const [row] = await (tx ?? this.db)
      .update(consultations)
      .set({
        date: input.date,
        time: input.time ?? null,
        weightKg: input.weightKg,
        heightM: input.heightM ?? null,
        armCm: input.armCm ?? null,
        waistCm: input.waistCm ?? null,
        legCm: input.legCm ?? null,
        hipCm: input.hipCm ?? null,
        notes: input.notes ?? null,
      })
      .where(activeConsultation(clinicId, patientId, consultationId))
      .returning(withIsFirst());
    return row;
  }

  /**
   * Soft-deletes a consultation (clinical records are never physically
   * deleted). Same lookup rules as update.
   */
  async softDelete(
    clinicId: string,
    patientId: string,
    consultationId: string,
    deletedAt: Date,
    tx?: Transaction,
  ): Promise<ConsultationRow | undefined> {
    const [row] = await (tx ?? this.db)
      .update(consultations)
      .set({ deletedAt })
      .where(activeConsultation(clinicId, patientId, consultationId))
      .returning(withIsFirst());
    return row;
  }
}

/**
 * Whether no earlier non-deleted consultation of the same patient exists.
 * Also right in the `RETURNING` of an insert or update: the subquery sees the
 * other rows as they were, and the row itself is left out by id.
 */
function isFirst() {
  return sql<boolean>`not exists (
    select 1 from ${consultations} p
    where p.patient_id = consultations.patient_id
      and p.clinic_id = consultations.clinic_id
      and p.id <> consultations.id
      and p.deleted_at is null
      and ${consultationOrder('p')} < ${consultationOrder('consultations')}
  )`;
}

function withIsFirst() {
  return { ...getTableColumns(consultations), isFirst: isFirst() };
}

function activeConsultation(
  clinicId: string,
  patientId: string,
  consultationId: string,
) {
  return and(
    eq(consultations.clinicId, clinicId),
    eq(consultations.patientId, patientId),
    eq(consultations.id, consultationId),
    isNull(consultations.deletedAt),
  );
}
