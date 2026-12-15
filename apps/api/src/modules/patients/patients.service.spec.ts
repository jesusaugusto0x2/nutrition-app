import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { RECENT_PATIENTS_LIMIT } from '@nutri/schemas';
import { ZodValidationException } from 'nestjs-zod';
import { CLOCK } from '../../common/clock/clock';
import {
  PatientsRepository,
  type PatientListRow,
  type PatientRow,
} from './patients.repository';
import { ClinicsService } from '../clinics/clinics.service';
import { PatientsService } from './patients.service';

const CLINIC_ID = '00000000-0000-4000-8000-00000000000a';
const PATIENT_ID = '00000000-0000-4000-8000-00000000000b';
const NOW = new Date('2026-12-04T15:30:00.000Z');

const row: PatientRow = {
  id: PATIENT_ID,
  clinicId: CLINIC_ID,
  firstName: 'Ana',
  lastName: 'Pérez',
  birthDate: '1990-05-10',
  sex: 'female',
  phone: null,
  address: null,
  lastViewedAt: null,
  archivedAt: null,
  createdAt: new Date('2026-01-01T10:00:00.000Z'),
  updatedAt: new Date('2026-01-02T10:00:00.000Z'),
  deletedAt: null,
};

const listRow: PatientListRow = {
  patient: row,
  lastConsultationDate: '2026-03-10',
  currentWeight: 69.5,
  previousWeight: 70.05,
};

describe('PatientsService', () => {
  let service: PatientsService;
  const repository = {
    findList: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findRecentlyViewed: vi.fn(),
    count: vi.fn(),
    markViewed: vi.fn(),
    setArchived: vi.fn(),
  };
  const clinics = { findRoleInClinic: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PatientsService,
        { provide: PatientsRepository, useValue: repository },
        { provide: ClinicsService, useValue: clinics },
        { provide: CLOCK, useValue: { now: () => NOW } },
      ],
    }).compile();
    service = moduleRef.get(PatientsService);
  });

  it('scopes every repository call to the given clinic', async () => {
    repository.findList.mockResolvedValue([listRow]);
    repository.findById.mockResolvedValue(row);
    repository.update.mockResolvedValue(row);

    await service.list(CLINIC_ID, { sort: 'recent', status: 'active' });
    await service.getById(CLINIC_ID, PATIENT_ID);
    await service.update(
      CLINIC_ID,
      PATIENT_ID,
      { phone: '555' },
      'America/Caracas',
    );

    expect(repository.findList).toHaveBeenCalledWith(CLINIC_ID, {
      sort: 'recent',
      status: 'active',
    });
    expect(repository.findById).toHaveBeenCalledWith(CLINIC_ID, PATIENT_ID);
    expect(repository.update).toHaveBeenCalledWith(CLINIC_ID, PATIENT_ID, {
      phone: '555',
    });
  });

  it('maps list rows to the API shape with a rounded trend', async () => {
    repository.findList.mockResolvedValue([listRow]);

    const [item] = await service.list(CLINIC_ID, {
      q: 'ana',
      sort: 'name',
      status: 'active',
    });

    expect(item).toEqual({
      id: PATIENT_ID,
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-05-10',
      sex: 'female',
      phone: null,
      address: null,
      archivedAt: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z',
      lastConsultation: { date: '2026-03-10', weightKg: 69.5 },
      currentWeight: 69.5,
      trendWeightKg: -0.55,
    });
    expect(item).not.toHaveProperty('clinicId');
    expect(item).not.toHaveProperty('deletedAt');
  });

  it('maps a patient without consultations to null weights', async () => {
    repository.findList.mockResolvedValue([
      {
        patient: row,
        lastConsultationDate: null,
        currentWeight: null,
        previousWeight: null,
      },
    ]);

    const [item] = await service.list(CLINIC_ID, {
      sort: 'recent',
      status: 'active',
    });

    expect(item.lastConsultation).toBeNull();
    expect(item.currentWeight).toBeNull();
    expect(item.trendWeightKg).toBeNull();
  });

  it('maps rows to the API shape without internal columns', async () => {
    repository.findById.mockResolvedValue(row);

    const patient = await service.getById(CLINIC_ID, PATIENT_ID);

    expect(patient).toEqual({
      id: PATIENT_ID,
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-05-10',
      sex: 'female',
      phone: null,
      address: null,
      archivedAt: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z',
    });
    expect(patient).not.toHaveProperty('clinicId');
    expect(patient).not.toHaveProperty('deletedAt');
  });

  it('throws NotFoundException when the patient is not in the clinic', async () => {
    repository.findById.mockResolvedValue(undefined);
    repository.update.mockResolvedValue(undefined);

    await expect(service.getById(CLINIC_ID, PATIENT_ID)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.update(
        CLINIC_ID,
        PATIENT_ID,
        { phone: '555' },
        'America/Caracas',
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(service.assertExists(CLINIC_ID, PATIENT_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('creates the patient in the given clinic', async () => {
    repository.create.mockResolvedValue(row);
    const input = {
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-05-10',
      sex: 'female' as const,
    };

    await expect(
      service.create(CLINIC_ID, input, 'America/Caracas'),
    ).resolves.toMatchObject({
      id: PATIENT_ID,
    });
    expect(repository.create).toHaveBeenCalledWith(CLINIC_ID, input);
  });

  describe('recordView', () => {
    it("records the view at the clock's time, scoped to the clinic", async () => {
      repository.markViewed.mockResolvedValue(true);

      await service.recordView(CLINIC_ID, PATIENT_ID);

      expect(repository.markViewed).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        NOW,
      );
    });

    it('answers 404 for a missing or foreign patient', async () => {
      repository.markViewed.mockResolvedValue(false);

      await expect(service.recordView(CLINIC_ID, PATIENT_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  it('lists the recently viewed patients with only the home fields', async () => {
    repository.findRecentlyViewed.mockResolvedValue([
      { patient: row, lastConsultationDate: '2026-03-10' },
    ]);

    const result = await service.listRecentlyViewed(CLINIC_ID);

    expect(repository.findRecentlyViewed).toHaveBeenCalledWith(
      CLINIC_ID,
      RECENT_PATIENTS_LIMIT,
    );
    expect(result).toEqual([
      {
        id: PATIENT_ID,
        firstName: 'Ana',
        lastName: 'Pérez',
        birthDate: '1990-05-10',
        sex: 'female',
        lastConsultationDate: '2026-03-10',
      },
    ]);
  });

  it('counts the patients of the clinic', async () => {
    repository.count.mockResolvedValue(7);

    await expect(service.count(CLINIC_ID)).resolves.toBe(7);
    expect(repository.count).toHaveBeenCalledWith(CLINIC_ID);
  });

  describe("the birth date cannot be after the clinic's today", () => {
    // NOW is 15:30 UTC on 4 December: the 4th in Caracas, the 5th in Auckland.
    const born = (birthDate: string) => ({
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate,
      sex: 'female' as const,
    });

    it('rejects a birth date tomorrow in the clinic before any write', async () => {
      await expect(
        service.create(CLINIC_ID, born('2026-12-05'), 'America/Caracas'),
      ).rejects.toBeInstanceOf(ZodValidationException);
      await expect(
        service.update(
          CLINIC_ID,
          PATIENT_ID,
          { birthDate: '2026-12-05' },
          'America/Caracas',
        ),
      ).rejects.toBeInstanceOf(ZodValidationException);
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it("accepts a clinic's today that is already tomorrow in UTC", async () => {
      repository.create.mockResolvedValue(row);

      await service.create(CLINIC_ID, born('2026-12-05'), 'Pacific/Auckland');

      expect(repository.create).toHaveBeenCalled();
    });
  });

  describe('archive and restore', () => {
    const USER_ID = '00000000-0000-4000-8000-00000000000c';

    it.each(['owner', 'nutritionist'] as const)(
      'lets the %s archive the patient at the clock time',
      async (role) => {
        clinics.findRoleInClinic.mockResolvedValue(role);
        repository.setArchived.mockResolvedValue({ ...row, archivedAt: NOW });

        const result = await service.archive(CLINIC_ID, USER_ID, PATIENT_ID);

        expect(clinics.findRoleInClinic).toHaveBeenCalledWith(
          USER_ID,
          CLINIC_ID,
        );
        expect(repository.setArchived).toHaveBeenCalledWith(
          CLINIC_ID,
          PATIENT_ID,
          NOW,
        );
        expect(result.archivedAt).toBe(NOW.toISOString());
        expect(result).not.toHaveProperty('clinicId');
      },
    );

    it('restores by clearing the archive time', async () => {
      clinics.findRoleInClinic.mockResolvedValue('owner');
      repository.setArchived.mockResolvedValue(row);

      const result = await service.restore(CLINIC_ID, USER_ID, PATIENT_ID);

      expect(repository.setArchived).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        null,
      );
      expect(result.archivedAt).toBeNull();
    });

    it('refuses an assistant or a non-member before touching the patient', async () => {
      clinics.findRoleInClinic.mockResolvedValueOnce('assistant');
      await expect(
        service.archive(CLINIC_ID, USER_ID, PATIENT_ID),
      ).rejects.toThrow(ForbiddenException);

      clinics.findRoleInClinic.mockResolvedValueOnce(null);
      await expect(
        service.restore(CLINIC_ID, USER_ID, PATIENT_ID),
      ).rejects.toThrow(ForbiddenException);

      expect(repository.setArchived).not.toHaveBeenCalled();
    });

    it('answers 404 for a missing, deleted or foreign patient', async () => {
      clinics.findRoleInClinic.mockResolvedValue('nutritionist');
      repository.setArchived.mockResolvedValue(undefined);

      await expect(
        service.archive(CLINIC_ID, USER_ID, PATIENT_ID),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.restore(CLINIC_ID, USER_ID, PATIENT_ID),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
