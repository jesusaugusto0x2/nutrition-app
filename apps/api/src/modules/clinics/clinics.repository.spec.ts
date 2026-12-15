import { eq } from 'drizzle-orm';
import type { DatabaseConnection } from '../../database/client';
import { clinics } from '../../database/schema';
import { createTestDatabase } from '../../database/testing/test-database';
import { ClinicsRepository } from './clinics.repository';

describe('ClinicsRepository', () => {
  let connection: DatabaseConnection;
  let repository: ClinicsRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new ClinicsRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  function findClinic(id: string) {
    return connection.db
      .select({ name: clinics.name, timeZone: clinics.timeZone })
      .from(clinics)
      .where(eq(clinics.id, id));
  }

  it('creates a clinic in Caracas time when no zone is given', async () => {
    const id = await repository.create({ name: 'Consultorio Ana' });

    await expect(findClinic(id)).resolves.toEqual([
      { name: 'Consultorio Ana', timeZone: 'America/Caracas' },
    ]);
  });

  it('creates a clinic in the given zone', async () => {
    const id = await repository.create({
      name: 'Consultorio Kiwi',
      timeZone: 'Pacific/Auckland',
    });

    await expect(findClinic(id)).resolves.toEqual([
      { name: 'Consultorio Kiwi', timeZone: 'Pacific/Auckland' },
    ]);
  });

  it('writes through the transaction it receives', async () => {
    let id = '';

    await expect(
      connection.db.transaction(async (tx) => {
        id = await repository.create({ name: 'Rolled back' }, tx);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');

    await expect(
      connection.db.select().from(clinics).where(eq(clinics.id, id)),
    ).resolves.toEqual([]);
  });

  it("updates only the given clinic's time zone", async () => {
    const id = await repository.create({ name: 'Updated' });
    const other = await repository.create({ name: 'Untouched' });

    await expect(
      repository.updateTimeZone(id, 'America/Bogota'),
    ).resolves.toEqual({ timeZone: 'America/Bogota' });
    await expect(findClinic(id)).resolves.toEqual([
      { name: 'Updated', timeZone: 'America/Bogota' },
    ]);
    await expect(findClinic(other)).resolves.toEqual([
      { name: 'Untouched', timeZone: 'America/Caracas' },
    ]);
  });

  it('updates nothing for an unknown clinic', async () => {
    await expect(
      repository.updateTimeZone(
        '00000000-0000-4000-8000-000000000999',
        'America/Bogota',
      ),
    ).resolves.toBeNull();
  });
});
