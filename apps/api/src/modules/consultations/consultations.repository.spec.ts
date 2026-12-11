import type { DatabaseConnection } from '../../database/client';
import { createTestDatabase } from '../../database/testing/test-database';
import {
  insertClinic,
  insertConsultation,
  insertPatient,
} from '../../database/testing/fixtures';
import { ConsultationsRepository } from './consultations.repository';

describe('ConsultationsRepository', () => {
  let connection: DatabaseConnection;
  let repository: ConsultationsRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new ConsultationsRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  it('lists a patient’s consultations, most recent first', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    await insertConsultation(connection.db, clinic.id, patient.id, {
      date: '2026-01-10',
    });
    await insertConsultation(connection.db, clinic.id, patient.id, {
      date: '2026-03-10',
    });

    const result = await repository.findByPatient(clinic.id, patient.id);

    expect(result.map((c) => c.date)).toEqual(['2026-03-10', '2026-01-10']);
  });

  it("cannot read another clinic's consultations", async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);
    await insertConsultation(connection.db, clinicB.id, patientOfB.id);

    await expect(
      repository.findByPatient(clinicA.id, patientOfB.id),
    ).resolves.toEqual([]);
  });

  it('rejects a consultation whose clinic differs from the patient’s', async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);

    // Enforced by the composite foreign key, not only by the service layer.
    await expect(
      repository.create(clinicA.id, patientOfB.id, {
        date: '2026-01-15',
        weightKg: 70,
      }),
    ).rejects.toThrow();
  });

  it('excludes soft-deleted consultations', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    await insertConsultation(connection.db, clinic.id, patient.id, {
      deletedAt: new Date(),
    });

    await expect(
      repository.findByPatient(clinic.id, patient.id),
    ).resolves.toEqual([]);
  });

  it('stores decimal measurements as numbers', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);

    const created = await repository.create(clinic.id, patient.id, {
      date: '2026-01-15',
      weightKg: 72.45,
      heightM: 1.68,
      waistCm: 81.5,
    });

    expect(created).toMatchObject({
      weightKg: 72.45,
      heightM: 1.68,
      waistCm: 81.5,
      armCm: null,
    });
  });

  it('updates a consultation and the list reflects it', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const consultation = await insertConsultation(
      connection.db,
      clinic.id,
      patient.id,
      { date: '2026-01-15', weightKg: 70 },
    );

    const updated = await repository.update(
      clinic.id,
      patient.id,
      consultation.id,
      { date: '2026-01-20', weightKg: 69.5, notes: 'Corrección de peso' },
    );

    expect(updated).toMatchObject({
      id: consultation.id,
      date: '2026-01-20',
      weightKg: 69.5,
      notes: 'Corrección de peso',
    });
    const list = await repository.findByPatient(clinic.id, patient.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ date: '2026-01-20', weightKg: 69.5 });
  });

  it('clears optional measurements when the update omits them', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const consultation = await insertConsultation(
      connection.db,
      clinic.id,
      patient.id,
      { waistCm: 80, notes: 'Nota inicial' },
    );

    const updated = await repository.update(
      clinic.id,
      patient.id,
      consultation.id,
      { date: '2026-01-15', weightKg: 70 },
    );

    expect(updated).toMatchObject({ waistCm: null, notes: null });
  });

  it("cannot update another clinic's consultation", async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);
    const consultationOfB = await insertConsultation(
      connection.db,
      clinicB.id,
      patientOfB.id,
    );

    await expect(
      repository.update(clinicA.id, patientOfB.id, consultationOfB.id, {
        date: '2026-01-20',
        weightKg: 65,
      }),
    ).resolves.toBeUndefined();
    await expect(
      repository.findByPatient(clinicB.id, patientOfB.id),
    ).resolves.toEqual([
      expect.objectContaining({ weightKg: 70, date: '2026-01-15' }),
    ]);
  });

  it('soft-deletes a consultation and it disappears from the list', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const consultation = await insertConsultation(
      connection.db,
      clinic.id,
      patient.id,
    );
    const deletedAt = new Date('2026-02-01T10:00:00.000Z');

    const deleted = await repository.softDelete(
      clinic.id,
      patient.id,
      consultation.id,
      deletedAt,
    );

    expect(deleted).toMatchObject({ id: consultation.id, deletedAt });
    await expect(
      repository.findByPatient(clinic.id, patient.id),
    ).resolves.toEqual([]);
  });

  it('does not soft-delete an already deleted consultation twice', async () => {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const consultation = await insertConsultation(
      connection.db,
      clinic.id,
      patient.id,
      { deletedAt: new Date('2026-02-01T10:00:00.000Z') },
    );

    await expect(
      repository.softDelete(
        clinic.id,
        patient.id,
        consultation.id,
        new Date('2026-02-02T10:00:00.000Z'),
      ),
    ).resolves.toBeUndefined();
  });

  it("cannot soft-delete another clinic's consultation", async () => {
    const clinicA = await insertClinic(connection.db);
    const clinicB = await insertClinic(connection.db);
    const patientOfB = await insertPatient(connection.db, clinicB.id);
    const consultationOfB = await insertConsultation(
      connection.db,
      clinicB.id,
      patientOfB.id,
    );

    await expect(
      repository.softDelete(
        clinicA.id,
        patientOfB.id,
        consultationOfB.id,
        new Date('2026-02-01T10:00:00.000Z'),
      ),
    ).resolves.toBeUndefined();
    await expect(
      repository.findByPatient(clinicB.id, patientOfB.id),
    ).resolves.toHaveLength(1);
  });

  describe('findOnDate', () => {
    const DAY = '2026-12-04';

    it('lists the day in registration order with the previous weight', async () => {
      const clinic = await insertClinic(connection.db);
      const returning = await insertPatient(connection.db, clinic.id, {
        firstName: 'Laura',
      });
      await insertConsultation(connection.db, clinic.id, returning.id, {
        date: '2026-10-01',
        weightKg: 72,
      });
      await insertConsultation(connection.db, clinic.id, returning.id, {
        date: '2026-11-01',
        weightKg: 71.5,
      });
      const newcomer = await insertPatient(connection.db, clinic.id, {
        firstName: 'Ana',
      });
      const first = await insertConsultation(
        connection.db,
        clinic.id,
        newcomer.id,
        { date: DAY, weightKg: 58.4, createdAt: new Date('2026-12-04T13:00Z') },
      );
      const second = await insertConsultation(
        connection.db,
        clinic.id,
        returning.id,
        { date: DAY, weightKg: 70.2, createdAt: new Date('2026-12-04T14:00Z') },
      );
      await insertConsultation(connection.db, clinic.id, returning.id, {
        date: '2026-12-03',
        weightKg: 99,
        deletedAt: new Date(),
      });

      const result = await repository.findOnDate(clinic.id, DAY);

      expect(result).toEqual([
        {
          id: first.id,
          weightKg: 58.4,
          previousWeightKg: null,
          patient: {
            id: newcomer.id,
            firstName: 'Ana',
            lastName: newcomer.lastName,
            birthDate: newcomer.birthDate,
            sex: newcomer.sex,
          },
        },
        expect.objectContaining({
          id: second.id,
          weightKg: 70.2,
          previousWeightKg: 71.5,
        }),
      ]);
    });

    it('takes the earlier consultation of the same day as the previous one', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: DAY,
        weightKg: 70,
        createdAt: new Date('2026-12-04T13:00Z'),
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: DAY,
        weightKg: 69.5,
        createdAt: new Date('2026-12-04T15:00Z'),
      });

      const result = await repository.findOnDate(clinic.id, DAY);

      expect(result.map((row) => row.previousWeightKg)).toEqual([null, 70]);
    });

    it('excludes other days, deleted consultations and deleted or archived patients', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-12-03',
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: DAY,
        deletedAt: new Date(),
      });
      const deletedPatient = await insertPatient(connection.db, clinic.id, {
        deletedAt: new Date(),
      });
      await insertConsultation(connection.db, clinic.id, deletedPatient.id, {
        date: DAY,
      });
      const archivedPatient = await insertPatient(connection.db, clinic.id, {
        archivedAt: new Date(),
      });
      await insertConsultation(connection.db, clinic.id, archivedPatient.id, {
        date: DAY,
      });

      await expect(repository.findOnDate(clinic.id, DAY)).resolves.toEqual([]);
    });

    it("never lists another clinic's consultations", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const patientOfB = await insertPatient(connection.db, clinicB.id);
      await insertConsultation(connection.db, clinicB.id, patientOfB.id, {
        date: DAY,
      });

      await expect(repository.findOnDate(clinicA.id, DAY)).resolves.toEqual([]);
    });
  });
});
