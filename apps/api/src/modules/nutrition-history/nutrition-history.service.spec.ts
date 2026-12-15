import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Patient } from '@nutri/schemas';
import { ZodValidationException } from 'nestjs-zod';
import { CLOCK } from '../../common/clock/clock';
import { PatientsService } from '../patients/patients.service';
import {
  NutritionHistoryRepository,
  type NutritionHistoryRow,
} from './nutrition-history.repository';
import { NutritionHistoryService } from './nutrition-history.service';

const CLINIC_ID = '00000000-0000-4000-8000-00000000000a';
const PATIENT_ID = '00000000-0000-4000-8000-00000000000b';
const HISTORY_ID = '00000000-0000-4000-8000-00000000000c';

const laura: Patient = {
  id: PATIENT_ID,
  firstName: 'Laura',
  lastName: 'Méndez',
  birthDate: '1992-08-18',
  sex: 'female',
  phone: null,
  address: null,
  archivedAt: null,
  createdAt: '2026-03-10T10:00:00.000Z',
  updatedAt: '2026-03-10T10:00:00.000Z',
};

function row(
  overrides: Partial<NutritionHistoryRow> = {},
): NutritionHistoryRow {
  return {
    id: HISTORY_ID,
    clinicId: CLINIC_ID,
    patientId: PATIENT_ID,
    historyDate: '2026-03-10',
    weightKg: 72.4,
    heightM: 1.62,
    guide: null,
    clinicalDiagnosis: 'Estreñimiento y ansiedad.',
    nutritionalDiagnosis: null,
    antecedents: { stress: 'yes', hypertension: 'no' },
    otherPathologies: [],
    observations: null,
    createdAt: new Date('2026-03-10T15:00:00.000Z'),
    updatedAt: new Date('2026-03-10T15:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  };
}

describe('NutritionHistoryService', () => {
  let service: NutritionHistoryService;
  const repository = { findByPatient: vi.fn(), upsert: vi.fn() };
  const patientsService = { getById: vi.fn() };
  let now: Date;

  beforeEach(async () => {
    vi.resetAllMocks();
    now = new Date('2026-06-01T15:00:00.000Z');
    const moduleRef = await Test.createTestingModule({
      providers: [
        NutritionHistoryService,
        { provide: NutritionHistoryRepository, useValue: repository },
        { provide: PatientsService, useValue: patientsService },
        { provide: CLOCK, useValue: { now: () => now } },
      ],
    }).compile();
    service = moduleRef.get(NutritionHistoryService);
  });

  describe('getByPatient', () => {
    it('returns null before the first save', async () => {
      patientsService.getById.mockResolvedValue(laura);
      repository.findByPatient.mockResolvedValue(undefined);

      await expect(
        service.getByPatient(CLINIC_ID, PATIENT_ID),
      ).resolves.toEqual({ history: null });
    });

    it('lists every applicable antecedent, unanswered ones included', async () => {
      patientsService.getById.mockResolvedValue(laura);
      repository.findByPatient.mockResolvedValue(row());

      const { history } = await service.getByPatient(CLINIC_ID, PATIENT_ID);

      expect(history?.antecedents).toMatchObject({
        stress: 'yes',
        hypertension: 'no',
        lowBackPain: 'unanswered',
        menstruation: 'unanswered',
      });
      // Laura is 33: menopause does not apply.
      expect(history?.antecedents).not.toHaveProperty('menopause');
      expect(history).not.toHaveProperty('clinicId');
      expect(history).not.toHaveProperty('deletedAt');
    });

    it('drops a stored answer that no longer applies', async () => {
      patientsService.getById.mockResolvedValue({ ...laura, sex: 'male' });
      repository.findByPatient.mockResolvedValue(
        row({ antecedents: { menstruation: 'yes', stress: 'yes' } }),
      );

      const { history } = await service.getByPatient(CLINIC_ID, PATIENT_ID);

      expect(history?.antecedents).not.toHaveProperty('menstruation');
      expect(history?.antecedents.stress).toBe('yes');
    });

    it("propagates the 404 of another clinic's patient", async () => {
      patientsService.getById.mockRejectedValue(
        new NotFoundException('Patient not found'),
      );

      await expect(service.getByPatient(CLINIC_ID, PATIENT_ID)).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.findByPatient).not.toHaveBeenCalled();
    });
  });

  describe('upsert', () => {
    const input = {
      historyDate: '2026-03-10',
      antecedents: {},
      otherPathologies: [],
    };
    const upsert = (body: Parameters<typeof service.upsert>[2]) =>
      service.upsert(CLINIC_ID, PATIENT_ID, body, 'America/Caracas');

    it('stores only yes and no answers and nulls omitted fields', async () => {
      patientsService.getById.mockResolvedValue(laura);
      repository.upsert.mockResolvedValue(row());

      await upsert({
        ...input,
        weightKg: 72.4,
        antecedents: {
          stress: 'yes',
          hypertension: 'no',
          lowBackPain: 'unanswered',
        },
      });

      expect(repository.upsert).toHaveBeenCalledWith(CLINIC_ID, PATIENT_ID, {
        historyDate: '2026-03-10',
        weightKg: 72.4,
        heightM: null,
        guide: null,
        clinicalDiagnosis: null,
        nutritionalDiagnosis: null,
        antecedents: { stress: 'yes', hypertension: 'no' },
        otherPathologies: [],
        observations: null,
      });
    });

    it('rejects an answer to an antecedent that does not apply', async () => {
      patientsService.getById.mockResolvedValue(laura);

      const error = await upsert({
        ...input,
        antecedents: { menopause: 'no' },
      }).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ZodValidationException);
      const zodError = (error as ZodValidationException).getZodError() as {
        issues: { path: PropertyKey[] }[];
      };
      expect(zodError.issues[0].path).toEqual(['antecedents', 'menopause']);
      expect(repository.upsert).not.toHaveBeenCalled();
    });

    it('accepts an unanswered antecedent that does not apply and drops it', async () => {
      patientsService.getById.mockResolvedValue(laura);
      repository.upsert.mockResolvedValue(row());

      await upsert({
        ...input,
        antecedents: { menopause: 'unanswered' },
      });

      expect(repository.upsert.mock.calls[0][2].antecedents).toEqual({});
    });

    it('judges applicability by age on the history date', async () => {
      const woman = { ...laura, birthDate: '1986-05-10' };
      patientsService.getById.mockResolvedValue(woman);
      repository.upsert.mockResolvedValue(row());

      await expect(
        upsert({
          ...input,
          historyDate: '2026-05-09',
          antecedents: { menopause: 'yes' },
        }),
      ).rejects.toThrow(ZodValidationException);
      await expect(
        upsert({
          ...input,
          historyDate: '2026-05-10',
          antecedents: { menopause: 'yes' },
        }),
      ).resolves.toBeDefined();
    });

    it('rejects a history date before the birth date', async () => {
      patientsService.getById.mockResolvedValue(laura);

      await expect(
        upsert({
          ...input,
          historyDate: '1990-01-01',
        }),
      ).rejects.toThrow(ZodValidationException);
      expect(repository.upsert).not.toHaveBeenCalled();
    });

    it("never writes for another clinic's patient", async () => {
      patientsService.getById.mockRejectedValue(
        new NotFoundException('Patient not found'),
      );

      await expect(upsert(input)).rejects.toThrow(NotFoundException);
      expect(repository.upsert).not.toHaveBeenCalled();
    });

    it("rejects a history date after the clinic's today, before any lookup", async () => {
      // 23:30 on 10 December in Caracas is already the 11th in UTC.
      now = new Date('2026-12-11T03:30:00.000Z');

      await expect(
        upsert({ ...input, historyDate: '2026-12-11' }),
      ).rejects.toThrow(ZodValidationException);
      expect(patientsService.getById).not.toHaveBeenCalled();

      patientsService.getById.mockResolvedValue(laura);
      repository.upsert.mockResolvedValue(row());
      await expect(
        upsert({ ...input, historyDate: '2026-12-10' }),
      ).resolves.toBeDefined();
    });
  });
});
