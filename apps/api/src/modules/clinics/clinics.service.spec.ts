import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Transaction } from '../../database/transaction-runner';
import { ClinicsRepository } from './clinics.repository';
import { ClinicsService } from './clinics.service';
import { MembershipsRepository } from './memberships.repository';

const USER_ID = '00000000-0000-4000-8000-000000000002';
const CLINIC_ID = '00000000-0000-4000-8000-000000000001';

describe('ClinicsService', () => {
  const clinicsRepository = { create: vi.fn(), updateTimeZone: vi.fn() };
  const repository = {
    create: vi.fn(),
    findFirstClinicByUser: vi.fn(),
    findAllByUser: vi.fn(),
    findRole: vi.fn(),
  };
  let service: ClinicsService;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ClinicsService,
        { provide: ClinicsRepository, useValue: clinicsRepository },
        { provide: MembershipsRepository, useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(ClinicsService);
  });

  it('creates the clinic and its owner inside the given transaction', async () => {
    const tx = {} as Transaction;
    clinicsRepository.create.mockResolvedValue(CLINIC_ID);

    await service.createWithOwner(
      { name: 'Clinic', ownerId: USER_ID, timeZone: 'America/Bogota' },
      tx,
    );

    expect(clinicsRepository.create).toHaveBeenCalledWith(
      { name: 'Clinic', timeZone: 'America/Bogota' },
      tx,
    );
    expect(repository.create).toHaveBeenCalledWith(
      { userId: USER_ID, clinicId: CLINIC_ID, role: 'owner' },
      tx,
    );
  });

  it("resolves the clinic and its zone from the user's membership", async () => {
    const clinic = { clinicId: CLINIC_ID, timeZone: 'America/Caracas' };
    repository.findFirstClinicByUser.mockResolvedValue(clinic);

    await expect(service.findClinicForUser(USER_ID)).resolves.toEqual(clinic);
    expect(repository.findFirstClinicByUser).toHaveBeenCalledWith(USER_ID);
  });

  it('resolves null for a user without a membership', async () => {
    repository.findFirstClinicByUser.mockResolvedValue(null);

    await expect(service.findClinicForUser(USER_ID)).resolves.toBeNull();
  });

  it("lists the user's memberships", async () => {
    const membership = {
      clinicId: CLINIC_ID,
      clinicName: 'Clinic',
      role: 'owner',
      timeZone: 'America/Caracas',
    };
    repository.findAllByUser.mockResolvedValue([membership]);

    await expect(service.listMembershipsForUser(USER_ID)).resolves.toEqual([
      membership,
    ]);
    expect(repository.findAllByUser).toHaveBeenCalledWith(USER_ID, undefined);
  });

  it("finds the user's role in a clinic", async () => {
    repository.findRole.mockResolvedValue('nutritionist');

    await expect(service.findRoleInClinic(USER_ID, CLINIC_ID)).resolves.toBe(
      'nutritionist',
    );
    expect(repository.findRole).toHaveBeenCalledWith(USER_ID, CLINIC_ID);
  });

  describe('updateSettings', () => {
    it("lets the owner change the clinic's time zone", async () => {
      repository.findRole.mockResolvedValue('owner');
      clinicsRepository.updateTimeZone.mockResolvedValue({
        timeZone: 'America/Bogota',
      });

      await expect(
        service.updateSettings(USER_ID, CLINIC_ID, {
          timeZone: 'America/Bogota',
        }),
      ).resolves.toEqual({ timeZone: 'America/Bogota' });
      expect(clinicsRepository.updateTimeZone).toHaveBeenCalledWith(
        CLINIC_ID,
        'America/Bogota',
      );
    });

    it.each(['nutritionist', 'assistant', null])(
      'refuses a %s and changes nothing',
      async (role) => {
        repository.findRole.mockResolvedValue(role);

        await expect(
          service.updateSettings(USER_ID, CLINIC_ID, {
            timeZone: 'America/Bogota',
          }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(clinicsRepository.updateTimeZone).not.toHaveBeenCalled();
      },
    );
  });
});
