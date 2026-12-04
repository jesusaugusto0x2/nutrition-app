import { eq } from 'drizzle-orm';
import type { DatabaseConnection } from '../../database/client';
import { nutritionHistories } from '../../database/schema';
import { createTestDatabase } from '../../database/testing/test-database';
import { insertClinic, insertPatient } from '../../database/testing/fixtures';
import {
  NutritionHistoryRepository,
  type NutritionHistoryValues,
} from './nutrition-history.repository';

const values: NutritionHistoryValues = {
  historyDate: '2026-03-10',
  weightKg: 72.4,
  heightM: 1.62,
  guide: null,
  clinicalDiagnosis: 'Estreñimiento y ansiedad.',
  nutritionalDiagnosis: 'Sobrepeso (IMC 27,6).',
  antecedents: { stress: 'yes', diabetes: 'no' },
  otherPathologies: ['Intolerancia a la lactosa'],
  observations: 'Toma poca agua.',
};

describe('NutritionHistoryRepository', () => {
  let connection: DatabaseConnection;
  let repository: NutritionHistoryRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new NutritionHistoryRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  it('creates the history and round-trips every field', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);

    await repository.upsert(clinic.id, patient.id, values);
    const found = await repository.findByPatient(clinic.id, patient.id);

    expect(found).toMatchObject({ ...values, clinicId: clinic.id });
  });

  it('replaces the live history instead of creating a second one', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const first = await repository.upsert(clinic.id, patient.id, values);

    const second = await repository.upsert(clinic.id, patient.id, {
      ...values,
      clinicalDiagnosis: null,
      antecedents: {},
      otherPathologies: [],
    });

    expect(second?.id).toBe(first?.id);
    expect(second).toMatchObject({
      clinicalDiagnosis: null,
      antecedents: {},
      otherPathologies: [],
    });
    expect(second?.updatedAt.getTime()).toBeGreaterThanOrEqual(
      first?.updatedAt.getTime() ?? 0,
    );
    const rows = await connection.db
      .select()
      .from(nutritionHistories)
      .where(eq(nutritionHistories.patientId, patient.id));
    expect(rows).toHaveLength(1);
  });

  it('starts a new history once the old one is soft-deleted', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const old = await repository.upsert(clinic.id, patient.id, values);
    await connection.db
      .update(nutritionHistories)
      .set({ deletedAt: new Date() })
      .where(eq(nutritionHistories.id, old?.id ?? ''));

    await expect(
      repository.findByPatient(clinic.id, patient.id),
    ).resolves.toBeUndefined();
    const fresh = await repository.upsert(clinic.id, patient.id, values);

    expect(fresh?.id).not.toBe(old?.id);
  });

  it("cannot read another clinic's history", async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);
    await repository.upsert(clinicB.id, patientOfB.id, values);

    await expect(
      repository.findByPatient(clinicA.id, patientOfB.id),
    ).resolves.toBeUndefined();
  });

  it("cannot write a history for another clinic's patient", async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);

    // Enforced by the composite foreign key, not only by the service layer.
    await expect(
      repository.upsert(clinicA.id, patientOfB.id, values),
    ).rejects.toThrow();
  });

  it("cannot overwrite another clinic's history", async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);
    await repository.upsert(clinicB.id, patientOfB.id, values);

    await expect(
      repository.upsert(clinicA.id, patientOfB.id, {
        ...values,
        observations: 'Cruzada',
      }),
    ).resolves.toBeUndefined();
    await expect(
      repository.findByPatient(clinicB.id, patientOfB.id),
    ).resolves.toMatchObject({ observations: 'Toma poca agua.' });
  });
});
