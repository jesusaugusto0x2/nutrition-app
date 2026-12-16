import { Inject, Injectable } from '@nestjs/common';
import type {
  CreatePatientInput,
  PatientListQuery,
  UpdatePatientInput,
} from '@nutri/schemas';
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  isNotNull,
  isNull,
  sql,
} from 'drizzle-orm';
import type { Database } from '../../database/client';
import { consultationOrder } from '../../database/consultation-order';
import { DATABASE } from '../../database/database.tokens';
import { consultations, patients } from '../../database/schema';

export type PatientRow = typeof patients.$inferSelect;

export type PatientListRow = {
  patient: PatientRow;
  lastConsultationDate: string | null;
  currentWeight: number | null;
  previousWeight: number | null;
};

export type RecentPatientRow = {
  patient: PatientRow;
  lastConsultationDate: string | null;
};

// Spanish accents folded to their base letters, applied in SQL with
// translate() so the search needs no extension and behaves identically on
// PGlite and Neon.
const ACCENTED = 'áàäâãéèëêíìïîóòöôõúùüûñç';
const UNACCENTED = 'aaaaaeeeeiiiiooooouuuunc';

/**
 * Data access for patients. Every query is scoped to a clinic and excludes
 * soft-deleted rows; there is intentionally no method without `clinicId`.
 */
@Injectable()
export class PatientsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * The clinic's patients with the weight of their two latest consultations,
   * searched by name and sorted for the list. Soft-deleted consultations do
   * not count towards the summary.
   */
  async findList(
    clinicId: string,
    query: PatientListQuery,
  ): Promise<PatientListRow[]> {
    // Latest consultation weights, as correlated subqueries: ::text keeps the
    // calendar date a `YYYY-MM-DD` string and ::float8 a JS number, whatever
    // the driver does with date and numeric types. The correlation is written
    // with the qualified table name on purpose: drizzle renders a column
    // interpolated into a sql fragment unqualified ("id"), which the
    // subquery would resolve against consultations itself and never match.
    const latestWeight = (offset: number) => sql<number | null>`(
      select c.weight_kg::float8 from ${consultations} c
      where c.patient_id = patients.id and c.clinic_id = patients.clinic_id
        and c.deleted_at is null
      order by ${consultationOrder('c')} desc
      limit 1 offset ${offset}
    )`;
    const enriched = this.db
      .select({
        ...getTableColumns(patients),
        lastConsultationDate: latestConsultationDate().as(
          'last_consultation_date',
        ),
        currentWeight: latestWeight(0).as('current_weight'),
        previousWeight: latestWeight(1).as('previous_weight'),
      })
      .from(patients)
      .where(
        and(
          activeInClinic(clinicId),
          query.status === 'archived'
            ? isNotNull(patients.archivedAt)
            : isNull(patients.archivedAt),
        ),
      )
      .as('enriched');

    const search = query.q
      ? sql`translate(lower(${enriched.firstName} || ' ' || ${enriched.lastName}), ${ACCENTED}, ${UNACCENTED})
          like '%' || translate(lower(${escapeLikePattern(query.q)}), ${ACCENTED}, ${UNACCENTED}) || '%'
          escape '\\'`
      : undefined;

    const rows = await this.db
      .select()
      .from(enriched)
      .where(search)
      .orderBy(
        ...(query.sort === 'name'
          ? [asc(enriched.lastName), asc(enriched.firstName)]
          : [
              sql`${enriched.lastConsultationDate} desc nulls last`,
              asc(enriched.lastName),
              asc(enriched.firstName),
            ]),
      );

    return rows.map(
      ({
        lastConsultationDate,
        currentWeight,
        previousWeight,
        ...patient
      }) => ({
        patient,
        lastConsultationDate,
        currentWeight,
        previousWeight,
      }),
    );
  }

  /**
   * The clinic's active (not archived) patients whose profile was opened,
   * most recent view first, with the date of their latest consultation.
   */
  async findRecentlyViewed(
    clinicId: string,
    limit: number,
  ): Promise<RecentPatientRow[]> {
    const rows = await this.db
      .select({
        ...getTableColumns(patients),
        lastConsultationDate: latestConsultationDate(),
      })
      .from(patients)
      .where(
        and(
          activeInClinic(clinicId),
          isNull(patients.archivedAt),
          isNotNull(patients.lastViewedAt),
        ),
      )
      .orderBy(desc(patients.lastViewedAt))
      .limit(limit);
    return rows.map(({ lastConsultationDate, ...patient }) => ({
      patient,
      lastConsultationDate,
    }));
  }

  /** How many active (not archived) patients the clinic has. */
  async count(clinicId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(patients)
      .where(and(activeInClinic(clinicId), isNull(patients.archivedAt)));
    return row.total;
  }

  /**
   * Archives the patient (`archivedAt` = the given time) or restores them
   * (`null`). Archiving an archived patient keeps the first time, so the
   * call is idempotent. `updated_at` keeps its value: archiving is a state
   * of the record, not an edit of the patient's data. Returns the row, or
   * undefined when the patient does not exist, is deleted or belongs to
   * another clinic.
   */
  async setArchived(
    clinicId: string,
    patientId: string,
    archivedAt: Date | null,
  ): Promise<PatientRow | undefined> {
    const [row] = await this.db
      .update(patients)
      .set({
        archivedAt: archivedAt
          ? sql`coalesce(${patients.archivedAt}, ${archivedAt.toISOString()}::timestamptz)`
          : null,
        updatedAt: sql`${patients.updatedAt}`,
      })
      .where(and(activeInClinic(clinicId), eq(patients.id, patientId)))
      .returning();
    return row;
  }

  /**
   * Records that the profile was opened. `updated_at` keeps its value: a view
   * is not an edit of the patient's data. Returns false when the patient does
   * not exist, is deleted or belongs to another clinic.
   */
  async markViewed(
    clinicId: string,
    patientId: string,
    viewedAt: Date,
  ): Promise<boolean> {
    const rows = await this.db
      .update(patients)
      .set({ lastViewedAt: viewedAt, updatedAt: sql`${patients.updatedAt}` })
      .where(and(activeInClinic(clinicId), eq(patients.id, patientId)))
      .returning({ id: patients.id });
    return rows.length > 0;
  }

  async findById(
    clinicId: string,
    patientId: string,
  ): Promise<PatientRow | undefined> {
    const [row] = await this.db
      .select()
      .from(patients)
      .where(and(activeInClinic(clinicId), eq(patients.id, patientId)))
      .limit(1);
    return row;
  }

  async create(
    clinicId: string,
    input: CreatePatientInput,
  ): Promise<PatientRow> {
    const [row] = await this.db
      .insert(patients)
      .values({ ...input, clinicId })
      .returning();
    return row;
  }

  async update(
    clinicId: string,
    patientId: string,
    input: UpdatePatientInput,
  ): Promise<PatientRow | undefined> {
    const [row] = await this.db
      .update(patients)
      .set(input)
      .where(and(activeInClinic(clinicId), eq(patients.id, patientId)))
      .returning();
    return row;
  }
}

/**
 * Date of the patient's latest non-deleted consultation as `YYYY-MM-DD`, for
 * a query over `patients`. The correlation names the table on purpose: drizzle
 * renders an interpolated column unqualified, which the subquery would
 * resolve against consultations itself.
 */
function latestConsultationDate() {
  return sql<string | null>`(select c.date::text from ${consultations} c
    where c.patient_id = patients.id and c.clinic_id = patients.clinic_id
      and c.deleted_at is null
    order by ${consultationOrder('c')} desc limit 1)`;
}

function activeInClinic(clinicId: string) {
  return and(eq(patients.clinicId, clinicId), isNull(patients.deletedAt));
}

/** `%`, `_` and `\` in the search text match literally, not as wildcards. */
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
