import { eq } from 'drizzle-orm';
import type { DatabaseConnection } from '../../database/client';
import { patients } from '../../database/schema';
import { createTestDatabase } from '../../database/testing/test-database';
import {
  insertClinic,
  insertConsultation,
  insertPatient,
} from '../../database/testing/fixtures';
import { PatientsRepository } from './patients.repository';

const BY_NAME = { sort: 'name', status: 'active' } as const;
const RECENT = { sort: 'recent', status: 'active' } as const;

describe('PatientsRepository', () => {
  let connection: DatabaseConnection;
  let repository: PatientsRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new PatientsRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  describe('clinic isolation', () => {
    it('lists only the patients of the requested clinic', async () => {
      const clinicA = await insertClinic(connection.db, 'Clinic A');
      const clinicB = await insertClinic(connection.db, 'Clinic B');
      const patientA = await insertPatient(connection.db, clinicA.id);
      await insertPatient(connection.db, clinicB.id);

      const result = await repository.findList(clinicA.id, BY_NAME);

      expect(result.map((row) => row.patient.id)).toEqual([patientA.id]);
    });

    it("cannot read another clinic's patient by id", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const patientOfB = await insertPatient(connection.db, clinicB.id);

      await expect(
        repository.findById(clinicA.id, patientOfB.id),
      ).resolves.toBeUndefined();
    });

    it("cannot update another clinic's patient", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const patientOfB = await insertPatient(connection.db, clinicB.id, {
        firstName: 'Original',
      });

      const result = await repository.update(clinicA.id, patientOfB.id, {
        firstName: 'Hijacked',
      });

      expect(result).toBeUndefined();
      const [stored] = await connection.db
        .select()
        .from(patients)
        .where(eq(patients.id, patientOfB.id));
      expect(stored.firstName).toBe('Original');
    });

    it('creates patients in the given clinic', async () => {
      const clinic = await insertClinic(connection.db);

      const created = await repository.create(clinic.id, {
        firstName: 'Ana',
        lastName: 'Pérez',
        birthDate: '1990-05-10',
        sex: 'female',
      });

      expect(created.clinicId).toBe(clinic.id);
      await expect(
        repository.findById(clinic.id, created.id),
      ).resolves.toMatchObject({ firstName: 'Ana' });
    });
  });

  describe('soft delete', () => {
    it('excludes soft-deleted patients from list, get and update', async () => {
      const clinic = await insertClinic(connection.db);
      const deleted = await insertPatient(connection.db, clinic.id, {
        deletedAt: new Date(),
      });

      await expect(repository.findList(clinic.id, BY_NAME)).resolves.toEqual(
        [],
      );
      await expect(
        repository.findById(clinic.id, deleted.id),
      ).resolves.toBeUndefined();
      await expect(
        repository.update(clinic.id, deleted.id, { firstName: 'X' }),
      ).resolves.toBeUndefined();
    });

    it('ignores soft-deleted consultations in the weight summary', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-01-10',
        weightKg: 70,
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-02-10',
        weightKg: 65,
        deletedAt: new Date(),
      });

      const [row] = await repository.findList(clinic.id, RECENT);

      expect(row.lastConsultationDate).toBe('2026-01-10');
      expect(row.currentWeight).toBe(70);
      expect(row.previousWeight).toBeNull();
    });
  });

  it('orders patients by last name, then first name', async () => {
    const clinic = await insertClinic(connection.db);
    await insertPatient(connection.db, clinic.id, {
      firstName: 'Beatriz',
      lastName: 'Zamora',
    });
    await insertPatient(connection.db, clinic.id, {
      firstName: 'Carla',
      lastName: 'Alvarez',
    });
    await insertPatient(connection.db, clinic.id, {
      firstName: 'Ana',
      lastName: 'Alvarez',
    });

    const result = await repository.findList(clinic.id, BY_NAME);

    expect(result.map((row) => row.patient.lastName)).toEqual([
      'Alvarez',
      'Alvarez',
      'Zamora',
    ]);
    expect(result.map((row) => row.patient.firstName)).toEqual([
      'Ana',
      'Carla',
      'Beatriz',
    ]);
  });

  it('refreshes updated_at on update', async () => {
    const clinic = await insertClinic(connection.db);
    const lastUpdate = new Date('2020-01-01T00:00:00.000Z');
    const patient = await insertPatient(connection.db, clinic.id, {
      updatedAt: lastUpdate,
    });

    const updated = await repository.update(clinic.id, patient.id, {
      phone: '555-0100',
    });

    expect(updated?.phone).toBe('555-0100');
    expect(updated?.updatedAt.getTime()).toBeGreaterThan(lastUpdate.getTime());
  });

  describe('weight summary', () => {
    it('returns the two latest consultation weights per patient', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-01-10',
        weightKg: 72,
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-03-10',
        weightKg: 70.5,
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-02-10',
        weightKg: 71,
      });

      const [row] = await repository.findList(clinic.id, RECENT);

      expect(row.lastConsultationDate).toBe('2026-03-10');
      expect(row.currentWeight).toBe(70.5);
      expect(row.previousWeight).toBe(71);
    });

    it('orders two consultations of one day by hour, like the profile', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-03-10',
        time: '15:00',
        weightKg: 69,
        createdAt: new Date('2026-03-10T12:00:00Z'),
      });
      // Registered later, but it happened in the morning.
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-03-10',
        time: '09:15',
        weightKg: 70,
        createdAt: new Date('2026-03-10T20:00:00Z'),
      });

      const [row] = await repository.findList(clinic.id, {
        sort: 'recent',
        status: 'active',
      });

      expect(row).toMatchObject({ currentWeight: 69, previousWeight: 70 });
    });

    it('returns null weights for a patient without consultations', async () => {
      const clinic = await insertClinic(connection.db);
      await insertPatient(connection.db, clinic.id);

      const [row] = await repository.findList(clinic.id, RECENT);

      expect(row.lastConsultationDate).toBeNull();
      expect(row.currentWeight).toBeNull();
      expect(row.previousWeight).toBeNull();
    });

    it('never summarizes another clinic’s consultations', async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const patientOfB = await insertPatient(connection.db, clinicB.id);
      await insertConsultation(connection.db, clinicB.id, patientOfB.id, {
        weightKg: 65,
      });

      await expect(repository.findList(clinicA.id, RECENT)).resolves.toEqual(
        [],
      );
    });
  });

  describe('search', () => {
    it('matches names without regard to accents', async () => {
      const clinic = await insertClinic(connection.db);
      const maria = await insertPatient(connection.db, clinic.id, {
        firstName: 'María',
        lastName: 'Gómez',
      });
      await insertPatient(connection.db, clinic.id, {
        firstName: 'Pedro',
        lastName: 'Luna',
      });

      const result = await repository.findList(clinic.id, {
        q: 'maria',
        sort: 'recent',
        status: 'active',
      });

      expect(result.map((row) => row.patient.id)).toEqual([maria.id]);
    });

    it('matches partial names across first and last name', async () => {
      const clinic = await insertClinic(connection.db);
      const ana = await insertPatient(connection.db, clinic.id, {
        firstName: 'Ana',
        lastName: 'Pérez',
      });
      await insertPatient(connection.db, clinic.id, {
        firstName: 'Luis',
        lastName: 'Perales',
      });

      const result = await repository.findList(clinic.id, {
        q: 'ana per',
        sort: 'recent',
        status: 'active',
      });

      expect(result.map((row) => row.patient.id)).toEqual([ana.id]);
    });

    it('treats like wildcards in the search text literally', async () => {
      const clinic = await insertClinic(connection.db);
      await insertPatient(connection.db, clinic.id, {
        firstName: 'Ana',
        lastName: 'Pérez',
      });

      await expect(
        repository.findList(clinic.id, { ...RECENT, q: '50%' }),
      ).resolves.toEqual([]);
    });

    it('never returns another clinic’s patients', async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      await insertPatient(connection.db, clinicB.id, { firstName: 'María' });

      await expect(
        repository.findList(clinicA.id, { ...RECENT, q: 'maria' }),
      ).resolves.toEqual([]);
    });
  });

  describe('sort', () => {
    it('puts the most recent consultation first and patients without any last', async () => {
      const clinic = await insertClinic(connection.db);
      const noConsultations = await insertPatient(connection.db, clinic.id, {
        firstName: 'Ana',
        lastName: 'Alvarez',
      });
      const older = await insertPatient(connection.db, clinic.id, {
        firstName: 'Beatriz',
        lastName: 'Zamora',
      });
      await insertConsultation(connection.db, clinic.id, older.id, {
        date: '2026-01-10',
      });
      const recent = await insertPatient(connection.db, clinic.id, {
        firstName: 'Carla',
        lastName: 'Mora',
      });
      await insertConsultation(connection.db, clinic.id, recent.id, {
        date: '2026-03-10',
      });

      const result = await repository.findList(clinic.id, RECENT);

      expect(result.map((row) => row.patient.id)).toEqual([
        recent.id,
        older.id,
        noConsultations.id,
      ]);
    });
  });

  describe('recently viewed', () => {
    it('lists viewed patients, most recent view first, up to the limit', async () => {
      const clinic = await insertClinic(connection.db);
      const first = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-12-01T10:00:00Z'),
      });
      const latest = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-12-03T10:00:00Z'),
      });
      const middle = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-12-02T10:00:00Z'),
      });
      await insertPatient(connection.db, clinic.id); // never viewed

      const all = await repository.findRecentlyViewed(clinic.id, 10);
      const limited = await repository.findRecentlyViewed(clinic.id, 2);

      expect(all.map((row) => row.patient.id)).toEqual([
        latest.id,
        middle.id,
        first.id,
      ]);
      expect(limited.map((row) => row.patient.id)).toEqual([
        latest.id,
        middle.id,
      ]);
    });

    it('includes the date of the latest non-deleted consultation', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-12-01T10:00:00Z'),
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-10-05',
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: '2026-11-20',
        deletedAt: new Date(),
      });
      const neverConsulted = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-11-01T10:00:00Z'),
      });

      const result = await repository.findRecentlyViewed(clinic.id, 10);

      expect(result).toEqual([
        expect.objectContaining({
          patient: expect.objectContaining({ id: patient.id }),
          lastConsultationDate: '2026-10-05',
        }),
        expect.objectContaining({
          patient: expect.objectContaining({ id: neverConsulted.id }),
          lastConsultationDate: null,
        }),
      ]);
    });

    it("never lists another clinic's or a deleted patient", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const viewedAt = new Date('2026-12-01T10:00:00Z');
      const patientA = await insertPatient(connection.db, clinicA.id, {
        lastViewedAt: viewedAt,
      });
      await insertPatient(connection.db, clinicA.id, {
        lastViewedAt: viewedAt,
        deletedAt: new Date(),
      });
      await insertPatient(connection.db, clinicB.id, {
        lastViewedAt: new Date('2026-12-04T10:00:00Z'),
      });

      const result = await repository.findRecentlyViewed(clinicA.id, 10);

      expect(result.map((row) => row.patient.id)).toEqual([patientA.id]);
    });
  });

  describe('count', () => {
    it("counts only the clinic's non-deleted patients", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      await insertPatient(connection.db, clinicA.id);
      await insertPatient(connection.db, clinicA.id);
      await insertPatient(connection.db, clinicA.id, { deletedAt: new Date() });
      await insertPatient(connection.db, clinicB.id);

      await expect(repository.count(clinicA.id)).resolves.toBe(2);
    });
  });

  describe('markViewed', () => {
    it('records the view without changing updated_at', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const viewedAt = new Date('2026-12-04T15:30:00Z');

      await expect(
        repository.markViewed(clinic.id, patient.id, viewedAt),
      ).resolves.toBe(true);

      const [row] = await connection.db
        .select()
        .from(patients)
        .where(eq(patients.id, patient.id));
      expect(row.lastViewedAt).toEqual(viewedAt);
      expect(row.updatedAt).toEqual(patient.updatedAt);
    });

    it("cannot mark another clinic's or a deleted patient as viewed", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const patientOfB = await insertPatient(connection.db, clinicB.id);
      const deleted = await insertPatient(connection.db, clinicA.id, {
        deletedAt: new Date(),
      });
      const viewedAt = new Date('2026-12-04T15:30:00Z');

      await expect(
        repository.markViewed(clinicA.id, patientOfB.id, viewedAt),
      ).resolves.toBe(false);
      await expect(
        repository.markViewed(clinicA.id, deleted.id, viewedAt),
      ).resolves.toBe(false);

      const [row] = await connection.db
        .select()
        .from(patients)
        .where(eq(patients.id, patientOfB.id));
      expect(row.lastViewedAt).toBeNull();
    });
  });

  describe('archive', () => {
    const ARCHIVED_AT = new Date('2026-12-10T15:00:00Z');

    it('archives without changing updated_at and keeps the first time', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);

      const archived = await repository.setArchived(
        clinic.id,
        patient.id,
        ARCHIVED_AT,
      );
      const again = await repository.setArchived(
        clinic.id,
        patient.id,
        new Date('2026-12-11T09:00:00Z'),
      );

      expect(archived?.archivedAt).toEqual(ARCHIVED_AT);
      expect(archived?.updatedAt).toEqual(patient.updatedAt);
      expect(again?.archivedAt).toEqual(ARCHIVED_AT);
    });

    it('restores an archived patient', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        archivedAt: ARCHIVED_AT,
      });

      const restored = await repository.setArchived(
        clinic.id,
        patient.id,
        null,
      );

      expect(restored?.archivedAt).toBeNull();
      expect(restored?.updatedAt).toEqual(patient.updatedAt);
    });

    it("cannot archive or restore another clinic's or a deleted patient", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      const patientOfB = await insertPatient(connection.db, clinicB.id, {
        archivedAt: ARCHIVED_AT,
      });
      const deleted = await insertPatient(connection.db, clinicA.id, {
        deletedAt: new Date(),
      });

      await expect(
        repository.setArchived(clinicA.id, patientOfB.id, null),
      ).resolves.toBeUndefined();
      await expect(
        repository.setArchived(clinicA.id, deleted.id, ARCHIVED_AT),
      ).resolves.toBeUndefined();

      const [row] = await connection.db
        .select()
        .from(patients)
        .where(eq(patients.id, patientOfB.id));
      expect(row.archivedAt).toEqual(ARCHIVED_AT);
    });

    it('lists archived patients only under the archived status, searchable', async () => {
      const clinic = await insertClinic(connection.db);
      const active = await insertPatient(connection.db, clinic.id, {
        firstName: 'Ana',
      });
      const archived = await insertPatient(connection.db, clinic.id, {
        firstName: 'Ánibal',
        archivedAt: ARCHIVED_AT,
      });

      const activeList = await repository.findList(clinic.id, RECENT);
      const archivedList = await repository.findList(clinic.id, {
        ...RECENT,
        status: 'archived',
      });
      const activeSearch = await repository.findList(clinic.id, {
        ...RECENT,
        q: 'ani',
      });
      const archivedSearch = await repository.findList(clinic.id, {
        ...RECENT,
        status: 'archived',
        q: 'ani',
      });

      expect(activeList.map((row) => row.patient.id)).toEqual([active.id]);
      expect(archivedList.map((row) => row.patient.id)).toEqual([archived.id]);
      expect(activeSearch).toEqual([]);
      expect(archivedSearch.map((row) => row.patient.id)).toEqual([
        archived.id,
      ]);
    });

    it("never lists another clinic's or a deleted archived patient", async () => {
      const clinicA = await insertClinic(connection.db);
      const clinicB = await insertClinic(connection.db);
      await insertPatient(connection.db, clinicB.id, {
        archivedAt: ARCHIVED_AT,
      });
      await insertPatient(connection.db, clinicA.id, {
        archivedAt: ARCHIVED_AT,
        deletedAt: new Date(),
      });

      await expect(
        repository.findList(clinicA.id, { ...RECENT, status: 'archived' }),
      ).resolves.toEqual([]);
    });

    it('leaves archived patients out of recently viewed and the count, but readable by id', async () => {
      const clinic = await insertClinic(connection.db);
      await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-12-04T10:00:00Z'),
      });
      const archived = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: new Date('2026-12-04T11:00:00Z'),
        archivedAt: ARCHIVED_AT,
      });

      const recent = await repository.findRecentlyViewed(clinic.id, 4);

      expect(recent).toHaveLength(1);
      expect(recent[0].patient.id).not.toBe(archived.id);
      await expect(repository.count(clinic.id)).resolves.toBe(1);
      await expect(
        repository.findById(clinic.id, archived.id),
      ).resolves.toMatchObject({ id: archived.id, archivedAt: ARCHIVED_AT });
    });
  });
});
