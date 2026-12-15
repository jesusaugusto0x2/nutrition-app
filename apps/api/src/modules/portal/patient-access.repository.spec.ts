import { eq } from 'drizzle-orm';
import type { DatabaseConnection } from '../../database/client';
import { patientAccess, patients } from '../../database/schema';
import {
  insertClinic,
  insertPatient,
  insertPatientAccess,
  insertUser,
} from '../../database/testing/fixtures';
import { createTestDatabase } from '../../database/testing/test-database';
import { PatientAccessRepository } from './patient-access.repository';

const REVOKED_AT = new Date('2026-03-01T00:00:00.000Z');
const DELETED_AT = new Date('2026-03-01T00:00:00.000Z');

describe('PatientAccessRepository', () => {
  let connection: DatabaseConnection;
  let repository: PatientAccessRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new PatientAccessRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  async function readAccess(id: string) {
    const [row] = await connection.db
      .select()
      .from(patientAccess)
      .where(eq(patientAccess.id, id));
    return row;
  }

  describe('grant', () => {
    const NOW = new Date('2026-12-07T10:00:00.000Z');

    async function grantRows(userId: string, patientId: string) {
      return connection.db
        .select()
        .from(patientAccess)
        .where(eq(patientAccess.userId, userId))
        .then((rows) => rows.filter((row) => row.patientId === patientId));
    }

    it('creates an active grant with its inviter', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const inviter = await insertUser(connection.db);

      await connection.db.transaction((tx) =>
        repository.grant(
          {
            userId: user.id,
            patientId: patient.id,
            relationship: 'guardian',
            invitedByUserId: inviter.id,
          },
          NOW,
          tx,
        ),
      );

      const rows = await grantRows(user.id, patient.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        relationship: 'guardian',
        invitedByUserId: inviter.id,
        revokedAt: null,
        createdAt: NOW,
      });
    });

    it('reactivates a revoked grant instead of inserting a second row', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const inviter = await insertUser(connection.db);
      const revoked = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        {
          relationship: 'self',
          revokedAt: REVOKED_AT,
          lastAccessedAt: REVOKED_AT,
        },
      );

      await connection.db.transaction((tx) =>
        repository.grant(
          {
            userId: user.id,
            patientId: patient.id,
            relationship: 'guardian',
            invitedByUserId: inviter.id,
          },
          NOW,
          tx,
        ),
      );

      const rows = await grantRows(user.id, patient.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: revoked.id,
        relationship: 'guardian',
        invitedByUserId: inviter.id,
        revokedAt: null,
        lastAccessedAt: null,
        createdAt: NOW,
      });
    });

    it('leaves an active grant untouched', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const inviter = await insertUser(connection.db);
      const active = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        { relationship: 'self' },
      );

      await connection.db.transaction((tx) =>
        repository.grant(
          {
            userId: user.id,
            patientId: patient.id,
            relationship: 'guardian',
            invitedByUserId: inviter.id,
          },
          NOW,
          tx,
        ),
      );

      const rows = await grantRows(user.id, patient.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: active.id,
        relationship: 'self',
        invitedByUserId: null,
        createdAt: active.createdAt,
      });
    });
  });

  describe('findGrantsByUser', () => {
    it('lists the active grants of the user with their clinic, across clinics', async () => {
      const firstClinic = await insertClinic(connection.db);
      const secondClinic = await insertClinic(connection.db);
      const first = await insertPatient(connection.db, firstClinic.id);
      const second = await insertPatient(connection.db, secondClinic.id);
      const user = await insertUser(connection.db);
      const firstAccess = await insertPatientAccess(
        connection.db,
        user.id,
        first.id,
        { createdAt: new Date('2026-01-01T00:00:00.000Z') },
      );
      const secondAccess = await insertPatientAccess(
        connection.db,
        user.id,
        second.id,
        { createdAt: new Date('2026-02-01T00:00:00.000Z') },
      );

      await expect(repository.findGrantsByUser(user.id)).resolves.toEqual([
        {
          accessId: firstAccess.id,
          patientId: first.id,
          clinicId: firstClinic.id,
        },
        {
          accessId: secondAccess.id,
          patientId: second.id,
          clinicId: secondClinic.id,
        },
      ]);
    });

    it("does not list another user's grants", async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const owner = await insertUser(connection.db);
      await insertPatientAccess(connection.db, owner.id, patient.id);
      const other = await insertUser(connection.db);

      await expect(repository.findGrantsByUser(other.id)).resolves.toEqual([]);
    });

    it('excludes revoked grants', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id, {
        revokedAt: REVOKED_AT,
      });

      await expect(repository.findGrantsByUser(user.id)).resolves.toEqual([]);
    });

    it('excludes soft-deleted patients', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        deletedAt: DELETED_AT,
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id);

      await expect(repository.findGrantsByUser(user.id)).resolves.toEqual([]);
    });

    it('hides an archived patient while keeping the grant for a restore', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        archivedAt: DELETED_AT,
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id);

      await expect(repository.findGrantsByUser(user.id)).resolves.toEqual([]);
      await expect(repository.findAllByUser(user.id)).resolves.toEqual([]);
      await expect(repository.findProfilesByUser(user.id)).resolves.toEqual([]);
      await expect(repository.hasAnyGrant(user.id)).resolves.toBe(true);

      await connection.db
        .update(patients)
        .set({ archivedAt: null })
        .where(eq(patients.id, patient.id));

      await expect(repository.findGrantsByUser(user.id)).resolves.toEqual([
        {
          accessId: expect.any(String),
          patientId: patient.id,
          clinicId: clinic.id,
        },
      ]);
    });
  });

  describe('findAllByUser', () => {
    it("lists the user's patients with names and relationship, across clinics", async () => {
      const firstClinic = await insertClinic(connection.db);
      const secondClinic = await insertClinic(connection.db);
      const first = await insertPatient(connection.db, firstClinic.id, {
        firstName: 'Luz',
        lastName: 'Rojas',
      });
      const second = await insertPatient(connection.db, secondClinic.id, {
        firstName: 'Mar',
        lastName: 'Rojas',
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, second.id, {
        relationship: 'self',
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
      });
      await insertPatientAccess(connection.db, user.id, first.id, {
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      });

      await expect(repository.findAllByUser(user.id)).resolves.toEqual([
        {
          patientId: first.id,
          firstName: 'Luz',
          lastName: 'Rojas',
          relationship: 'guardian',
        },
        {
          patientId: second.id,
          firstName: 'Mar',
          lastName: 'Rojas',
          relationship: 'self',
        },
      ]);
    });

    it("does not list another user's patients", async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const owner = await insertUser(connection.db);
      await insertPatientAccess(connection.db, owner.id, patient.id);
      const other = await insertUser(connection.db);

      await expect(repository.findAllByUser(other.id)).resolves.toEqual([]);
    });

    it('excludes revoked grants and soft-deleted patients', async () => {
      const clinic = await insertClinic(connection.db);
      const revoked = await insertPatient(connection.db, clinic.id);
      const deleted = await insertPatient(connection.db, clinic.id, {
        deletedAt: DELETED_AT,
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, revoked.id, {
        revokedAt: REVOKED_AT,
      });
      await insertPatientAccess(connection.db, user.id, deleted.id);

      await expect(repository.findAllByUser(user.id)).resolves.toEqual([]);
    });
  });

  describe('hasAnyGrant', () => {
    it('is true for a user whose only grant was revoked', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id, {
        revokedAt: REVOKED_AT,
      });

      await expect(repository.hasAnyGrant(user.id)).resolves.toBe(true);
    });

    it('is false for a user who never had a grant', async () => {
      const user = await insertUser(connection.db);

      await expect(repository.hasAnyGrant(user.id)).resolves.toBe(false);
    });
  });

  describe('findProfilesByUser', () => {
    it('lists the active profiles with clinic and inviter, across clinics', async () => {
      const firstClinic = await insertClinic(connection.db, 'Nutrición Rojas');
      const secondClinic = await insertClinic(
        connection.db,
        'Centro Equilibrio',
      );
      const inviter = await insertUser(connection.db, {
        name: 'Carmen Rojas',
      });
      const first = await insertPatient(connection.db, firstClinic.id, {
        firstName: 'Laura',
        lastName: 'Méndez',
        birthDate: '1992-03-10',
        phone: '0414-555-0132',
        address: 'Calle 1',
      });
      const second = await insertPatient(connection.db, secondClinic.id, {
        firstName: 'Laura',
        lastName: 'Méndez',
        birthDate: '1992-03-10',
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, first.id, {
        relationship: 'self',
        invitedByUserId: inviter.id,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      await insertPatientAccess(connection.db, user.id, second.id, {
        relationship: 'self',
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
      });

      await expect(repository.findProfilesByUser(user.id)).resolves.toEqual([
        {
          patientId: first.id,
          firstName: 'Laura',
          lastName: 'Méndez',
          birthDate: '1992-03-10',
          relationship: 'self',
          clinicName: 'Nutrición Rojas',
          timeZone: 'America/Caracas',
          invitedByName: 'Carmen Rojas',
        },
        {
          patientId: second.id,
          firstName: 'Laura',
          lastName: 'Méndez',
          birthDate: '1992-03-10',
          relationship: 'self',
          clinicName: 'Centro Equilibrio',
          timeZone: 'America/Caracas',
          invitedByName: null,
        },
      ]);
    });

    it("excludes revoked grants, deleted patients and another user's grants", async () => {
      const clinic = await insertClinic(connection.db);
      const revoked = await insertPatient(connection.db, clinic.id);
      const deleted = await insertPatient(connection.db, clinic.id, {
        deletedAt: DELETED_AT,
      });
      const othersPatient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const other = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, revoked.id, {
        revokedAt: REVOKED_AT,
      });
      await insertPatientAccess(connection.db, user.id, deleted.id);
      await insertPatientAccess(connection.db, other.id, othersPatient.id);

      await expect(repository.findProfilesByUser(user.id)).resolves.toEqual([]);
    });
  });

  describe('touchLastAccessed', () => {
    it('records the first access', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
      );
      const now = new Date('2026-06-01T12:00:00.000Z');

      await repository.touchLastAccessed(
        access.id,
        now,
        new Date('2026-06-01T11:00:00.000Z'),
      );

      expect((await readAccess(access.id)).lastAccessedAt).toEqual(now);
    });

    it('leaves a recent access as it is', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const recent = new Date('2026-06-01T11:30:00.000Z');
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        { lastAccessedAt: recent },
      );

      await repository.touchLastAccessed(
        access.id,
        new Date('2026-06-01T12:00:00.000Z'),
        new Date('2026-06-01T11:00:00.000Z'),
      );

      expect((await readAccess(access.id)).lastAccessedAt).toEqual(recent);
    });

    it('updates an access older than the window', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        { lastAccessedAt: new Date('2026-05-01T00:00:00.000Z') },
      );
      const now = new Date('2026-06-01T12:00:00.000Z');

      await repository.touchLastAccessed(
        access.id,
        now,
        new Date('2026-06-01T11:00:00.000Z'),
      );

      expect((await readAccess(access.id)).lastAccessedAt).toEqual(now);
    });
  });

  describe('findActiveByPatient', () => {
    it("lists the patient's active grants with who holds them", async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const mother = await insertUser(connection.db, {
        name: 'Andrea Herrera',
        email: 'andrea.herrera@example.com',
      });
      const father = await insertUser(connection.db, { name: 'Luis Herrera' });
      const createdAt = new Date('2026-09-14T10:00:00.000Z');
      const lastAccessedAt = new Date('2026-12-05T09:00:00.000Z');
      const access = await insertPatientAccess(
        connection.db,
        mother.id,
        patient.id,
        { createdAt, lastAccessedAt },
      );
      await insertPatientAccess(connection.db, father.id, patient.id, {
        revokedAt: REVOKED_AT,
      });

      await expect(
        repository.findActiveByPatient(clinic.id, patient.id),
      ).resolves.toEqual([
        {
          id: access.id,
          name: 'Andrea Herrera',
          email: 'andrea.herrera@example.com',
          relationship: 'guardian',
          createdAt,
          lastAccessedAt,
        },
      ]);
    });

    it("cannot list another clinic's patient grants", async () => {
      const clinic = await insertClinic(connection.db);
      const otherClinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, otherClinic.id);
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id);

      await expect(
        repository.findActiveByPatient(clinic.id, patient.id),
      ).resolves.toEqual([]);
    });

    it('excludes a soft-deleted patient', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        deletedAt: DELETED_AT,
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id);

      await expect(
        repository.findActiveByPatient(clinic.id, patient.id),
      ).resolves.toEqual([]);
    });
  });

  describe('findActiveByPatient (archived patient)', () => {
    it("still lists an archived patient's grants to the clinic", async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        archivedAt: DELETED_AT,
      });
      const user = await insertUser(connection.db);
      await insertPatientAccess(connection.db, user.id, patient.id);

      await expect(
        repository.findActiveByPatient(clinic.id, patient.id),
      ).resolves.toHaveLength(1);
    });
  });

  describe('revoke', () => {
    it('revokes an active grant of the clinic', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
      );
      const now = new Date('2026-12-05T10:00:00.000Z');

      await expect(
        repository.revoke(clinic.id, patient.id, access.id, now),
      ).resolves.toBe(true);
      expect((await readAccess(access.id)).revokedAt).toEqual(now);
    });

    it("cannot revoke another clinic's grant", async () => {
      const clinic = await insertClinic(connection.db);
      const otherClinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, otherClinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
      );

      await expect(
        repository.revoke(clinic.id, patient.id, access.id, new Date()),
      ).resolves.toBe(false);
      expect((await readAccess(access.id)).revokedAt).toBeNull();
    });

    it('cannot revoke a grant through another patient of the clinic', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const otherPatient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        otherPatient.id,
      );

      await expect(
        repository.revoke(clinic.id, patient.id, access.id, new Date()),
      ).resolves.toBe(false);
      expect((await readAccess(access.id)).revokedAt).toBeNull();
    });

    it('does not revoke twice', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        { revokedAt: REVOKED_AT },
      );

      await expect(
        repository.revoke(clinic.id, patient.id, access.id, new Date()),
      ).resolves.toBe(false);
      expect((await readAccess(access.id)).revokedAt).toEqual(REVOKED_AT);
    });
  });
});
