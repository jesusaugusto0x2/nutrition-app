import type { DatabaseConnection } from '../../database/client';
import {
  insertClinic,
  insertMembership,
  insertUser,
} from '../../database/testing/fixtures';
import { createTestDatabase } from '../../database/testing/test-database';
import { MembershipsRepository } from './memberships.repository';

describe('MembershipsRepository', () => {
  let connection: DatabaseConnection;
  let repository: MembershipsRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new MembershipsRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  it('creates a membership with the given role', async () => {
    const clinic = await insertClinic(connection.db, 'New clinic');
    const user = await insertUser(connection.db);

    await repository.create({
      userId: user.id,
      clinicId: clinic.id,
      role: 'owner',
    });

    await expect(repository.findAllByUser(user.id)).resolves.toEqual([
      {
        clinicId: clinic.id,
        clinicName: 'New clinic',
        role: 'owner',
        timeZone: 'America/Caracas',
      },
    ]);
  });

  it('writes through the transaction it receives', async () => {
    const clinic = await insertClinic(connection.db);
    const user = await insertUser(connection.db);

    await expect(
      connection.db.transaction(async (tx) => {
        await repository.create(
          { userId: user.id, clinicId: clinic.id, role: 'owner' },
          tx,
        );
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');

    await expect(repository.findAllByUser(user.id)).resolves.toEqual([]);
  });

  it("finds the clinic of the user's membership with its time zone", async () => {
    const clinic = await insertClinic(
      connection.db,
      'Kiwi',
      'Pacific/Auckland',
    );
    const user = await insertUser(connection.db);
    await insertMembership(connection.db, user.id, clinic.id);

    await expect(repository.findFirstClinicByUser(user.id)).resolves.toEqual({
      clinicId: clinic.id,
      timeZone: 'Pacific/Auckland',
    });
  });

  it('finds nothing for a user without a membership', async () => {
    const clinic = await insertClinic(connection.db);
    const member = await insertUser(connection.db);
    await insertMembership(connection.db, member.id, clinic.id);
    const other = await insertUser(connection.db);

    await expect(
      repository.findFirstClinicByUser(other.id),
    ).resolves.toBeNull();
  });

  it('returns the oldest membership of a user with several', async () => {
    const first = await insertClinic(connection.db);
    const second = await insertClinic(connection.db);
    const user = await insertUser(connection.db);
    await insertMembership(connection.db, user.id, second.id, {
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
    });
    await insertMembership(connection.db, user.id, first.id, {
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await expect(repository.findFirstClinicByUser(user.id)).resolves.toEqual({
      clinicId: first.id,
      timeZone: 'America/Caracas',
    });
  });

  it("lists the user's clinics with name, role and zone, oldest first", async () => {
    const first = await insertClinic(
      connection.db,
      'First clinic',
      'America/Bogota',
    );
    const second = await insertClinic(connection.db, 'Second clinic');
    const user = await insertUser(connection.db);
    await insertMembership(connection.db, user.id, second.id, {
      role: 'assistant',
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
    });
    await insertMembership(connection.db, user.id, first.id, {
      role: 'nutritionist',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await expect(repository.findAllByUser(user.id)).resolves.toEqual([
      {
        clinicId: first.id,
        clinicName: 'First clinic',
        role: 'nutritionist',
        timeZone: 'America/Bogota',
      },
      {
        clinicId: second.id,
        clinicName: 'Second clinic',
        role: 'assistant',
        timeZone: 'America/Caracas',
      },
    ]);
  });

  it("does not list another user's clinics", async () => {
    const clinic = await insertClinic(connection.db);
    const member = await insertUser(connection.db);
    await insertMembership(connection.db, member.id, clinic.id);
    const other = await insertUser(connection.db);

    await expect(repository.findAllByUser(other.id)).resolves.toEqual([]);
  });

  it("finds the user's role in the clinic", async () => {
    const clinic = await insertClinic(connection.db);
    const user = await insertUser(connection.db);
    await insertMembership(connection.db, user.id, clinic.id, {
      role: 'assistant',
    });

    await expect(repository.findRole(user.id, clinic.id)).resolves.toBe(
      'assistant',
    );
  });

  it('finds no role in a clinic the user does not belong to', async () => {
    const clinic = await insertClinic(connection.db);
    const otherClinic = await insertClinic(connection.db);
    const user = await insertUser(connection.db);
    await insertMembership(connection.db, user.id, otherClinic.id);

    await expect(repository.findRole(user.id, clinic.id)).resolves.toBeNull();
  });
});
