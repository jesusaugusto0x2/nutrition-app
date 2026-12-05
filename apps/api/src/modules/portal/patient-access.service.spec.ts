import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CLOCK } from '../../common/clock/clock';
import { ClinicsService } from '../clinics/clinics.service';
import { PatientsService } from '../patients/patients.service';
import { PatientAccessRepository } from './patient-access.repository';
import {
  LAST_ACCESS_REFRESH_MS,
  PatientAccessService,
} from './patient-access.service';

const USER_ID = '00000000-0000-4000-8000-000000000003';
const CLINIC_ID = '00000000-0000-4000-8000-000000000001';
const PATIENT_ID = '00000000-0000-4000-8000-000000000010';
const ACCESS_ID = '00000000-0000-4000-8000-000000000020';
const NOW = new Date('2026-12-05T12:00:00.000Z');

describe('PatientAccessService', () => {
  const repository = {
    findGrantsByUser: vi.fn(),
    findAllByUser: vi.fn(),
    hasAnyGrant: vi.fn(),
    findProfilesByUser: vi.fn(),
    touchLastAccessed: vi.fn(),
    findActiveByPatient: vi.fn(),
    revoke: vi.fn(),
  };
  const patientsService = { assertExists: vi.fn() };
  const clinicsService = { findRoleInClinic: vi.fn() };
  let service: PatientAccessService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PatientAccessService,
        { provide: PatientAccessRepository, useValue: repository },
        { provide: PatientsService, useValue: patientsService },
        { provide: ClinicsService, useValue: clinicsService },
        { provide: CLOCK, useValue: { now: () => NOW } },
      ],
    }).compile();
    service = moduleRef.get(PatientAccessService);
  });

  it('lists the active grants of the user', async () => {
    const grant = {
      accessId: ACCESS_ID,
      patientId: PATIENT_ID,
      clinicId: CLINIC_ID,
    };
    repository.findGrantsByUser.mockResolvedValue([grant]);

    await expect(service.listGrants(USER_ID)).resolves.toEqual([grant]);
    expect(repository.findGrantsByUser).toHaveBeenCalledWith(USER_ID);
  });

  it('lists the patients with their names and relationship', async () => {
    const access = {
      patientId: PATIENT_ID,
      firstName: 'Luz',
      lastName: 'Rojas',
      relationship: 'self',
    };
    repository.findAllByUser.mockResolvedValue([access]);

    await expect(service.listForUser(USER_ID)).resolves.toEqual([access]);
    expect(repository.findAllByUser).toHaveBeenCalledWith(USER_ID, undefined);
  });

  it('records an access at most once per refresh window', async () => {
    await service.recordAccess(ACCESS_ID);

    expect(repository.touchLastAccessed).toHaveBeenCalledWith(
      ACCESS_ID,
      NOW,
      new Date(NOW.getTime() - LAST_ACCESS_REFRESH_MS),
    );
  });

  describe('listForPatient', () => {
    it("lists the patient's grants as the clinic sees them", async () => {
      repository.findActiveByPatient.mockResolvedValue([
        {
          id: ACCESS_ID,
          name: 'Andrea Herrera',
          email: 'andrea@example.com',
          relationship: 'guardian',
          createdAt: new Date('2026-09-14T10:00:00.000Z'),
          lastAccessedAt: null,
        },
      ]);

      await expect(
        service.listForPatient(CLINIC_ID, PATIENT_ID),
      ).resolves.toEqual([
        {
          id: ACCESS_ID,
          name: 'Andrea Herrera',
          email: 'andrea@example.com',
          relationship: 'guardian',
          activeSince: '2026-09-14T10:00:00.000Z',
          lastAccessedAt: null,
        },
      ]);
      expect(patientsService.assertExists).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
      );
      expect(repository.findActiveByPatient).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
      );
    });

    it("cannot list another clinic's patient", async () => {
      patientsService.assertExists.mockRejectedValue(new NotFoundException());

      await expect(
        service.listForPatient(CLINIC_ID, PATIENT_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findActiveByPatient).not.toHaveBeenCalled();
    });
  });

  describe('revoke', () => {
    it.each(['owner', 'nutritionist'] as const)(
      'lets a clinic %s revoke a grant',
      async (role) => {
        clinicsService.findRoleInClinic.mockResolvedValue(role);
        repository.revoke.mockResolvedValue(true);

        await service.revoke(CLINIC_ID, USER_ID, PATIENT_ID, ACCESS_ID);

        expect(clinicsService.findRoleInClinic).toHaveBeenCalledWith(
          USER_ID,
          CLINIC_ID,
        );
        expect(repository.revoke).toHaveBeenCalledWith(
          CLINIC_ID,
          PATIENT_ID,
          ACCESS_ID,
          NOW,
        );
      },
    );

    it('forbids an assistant from revoking', async () => {
      clinicsService.findRoleInClinic.mockResolvedValue('assistant');

      await expect(
        service.revoke(CLINIC_ID, USER_ID, PATIENT_ID, ACCESS_ID),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.revoke).not.toHaveBeenCalled();
    });

    it('forbids a user without a role in the clinic', async () => {
      clinicsService.findRoleInClinic.mockResolvedValue(null);

      await expect(
        service.revoke(CLINIC_ID, USER_ID, PATIENT_ID, ACCESS_ID),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.revoke).not.toHaveBeenCalled();
    });

    it("cannot revoke through another clinic's patient", async () => {
      clinicsService.findRoleInClinic.mockResolvedValue('owner');
      patientsService.assertExists.mockRejectedValue(new NotFoundException());

      await expect(
        service.revoke(CLINIC_ID, USER_ID, PATIENT_ID, ACCESS_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.revoke).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown, revoked or foreign grant', async () => {
      clinicsService.findRoleInClinic.mockResolvedValue('owner');
      repository.revoke.mockResolvedValue(false);

      await expect(
        service.revoke(CLINIC_ID, USER_ID, PATIENT_ID, ACCESS_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
