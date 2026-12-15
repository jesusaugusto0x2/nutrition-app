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

  describe('hour, order and first consultation', () => {
    const DAY = '2026-12-04';

    async function patientWith(
      rows: { weightKg: number; date?: string; time?: string }[],
    ) {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const ids: string[] = [];
      for (const [index, row] of rows.entries()) {
        const { id } = await insertConsultation(
          connection.db,
          clinic.id,
          patient.id,
          {
            date: DAY,
            createdAt: new Date(Date.UTC(2026, 11, 4, 12, index)),
            ...row,
          },
        );
        ids.push(id);
      }
      const list = () => repository.findByPatient(clinic.id, patient.id);
      return { clinic, patient, ids, list };
    }

    const summary = (
      rows: { weightKg: number; isFirst: boolean }[],
    ): [number, boolean][] => rows.map((row) => [row.weightKg, row.isFirst]);

    it('orders one day by hour, whatever the registration order', async () => {
      const { clinic, list } = await patientWith([
        { weightKg: 1, time: '15:00' },
        { weightKg: 2, time: '09:15' },
      ]);

      expect(summary(await list())).toEqual([
        [1, false],
        [2, true],
      ]);
      // Home reads the same order the other way round, and «previous» too.
      const day = await repository.findOnDate(clinic.id, DAY);
      expect(
        day.map((row) => [row.weightKg, row.previousWeightKg, row.isFirst]),
      ).toEqual([
        [2, null, true],
        [1, 2, false],
      ]);
    });

    it('counts a consultation without an hour as the last of its day', async () => {
      const { clinic, list } = await patientWith([
        { weightKg: 1 },
        { weightKg: 2 },
        { weightKg: 3, time: '23:59' },
        { weightKg: 4, date: '2026-12-05', time: '00:00' },
      ]);

      expect(summary(await list())).toEqual([
        [4, false],
        [2, false],
        [1, false],
        [3, true],
      ]);
      const day = await repository.findOnDate(clinic.id, DAY);
      expect(day.map((row) => row.weightKg)).toEqual([3, 1, 2]);
    });

    it('returns on create whether the new one is the first', async () => {
      const { clinic, patient } = await patientWith([{ weightKg: 1 }]);

      const later = await repository.create(clinic.id, patient.id, {
        date: '2026-12-05',
        weightKg: 2,
      });
      const backdated = await repository.create(clinic.id, patient.id, {
        date: '2026-12-01',
        time: '08:30',
        weightKg: 3,
      });

      expect(later).toMatchObject({ isFirst: false, time: null });
      expect(backdated).toMatchObject({ isFirst: true, time: '08:30:00' });
    });

    it('moves «first» when a consultation is re-dated or deleted', async () => {
      const { clinic, patient, ids, list } = await patientWith([
        { weightKg: 1, date: '2026-12-01' },
        { weightKg: 2, date: '2026-12-02' },
        { weightKg: 3, date: '2026-12-03' },
      ]);

      const moved = await repository.update(clinic.id, patient.id, ids[0], {
        date: DAY,
        weightKg: 1,
      });
      expect(moved?.isFirst).toBe(false);
      expect(summary(await list())).toEqual([
        [1, false],
        [3, false],
        [2, true],
      ]);

      await repository.softDelete(clinic.id, patient.id, ids[1], new Date());
      expect(summary(await list())).toEqual([
        [1, false],
        [3, true],
      ]);
    });

    it('updates the hour, and clears it when the update omits it', async () => {
      const { clinic, patient, ids } = await patientWith([
        { weightKg: 1, time: '09:15' },
      ]);
      const input = { date: DAY, weightKg: 1 };

      const changed = await repository.update(clinic.id, patient.id, ids[0], {
        ...input,
        time: '10:00',
      });
      const cleared = await repository.update(
        clinic.id,
        patient.id,
        ids[0],
        input,
      );

      expect(changed?.time).toBe('10:00:00');
      expect(cleared?.time).toBeNull();
    });

    it("is never affected by another patient's or clinic's consultations", async () => {
      const { clinic, list } = await patientWith([{ weightKg: 1 }]);
      const neighbour = await insertPatient(connection.db, clinic.id);
      await insertConsultation(connection.db, clinic.id, neighbour.id, {
        date: '2026-01-01',
      });
      const other = await insertClinic(connection.db);
      const foreign = await insertPatient(connection.db, other.id);
      await insertConsultation(connection.db, other.id, foreign.id, {
        date: '2026-01-01',
      });

      expect(summary(await list())).toEqual([[1, true]]);
    });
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
          time: null,
          isFirst: true,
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
          isFirst: false,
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
