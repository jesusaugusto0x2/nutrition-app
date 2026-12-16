import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ZodValidationException } from 'nestjs-zod';
import { CLOCK } from '../../common/clock/clock';
import { PatientsService } from '../patients/patients.service';
import {
  ConsultationsRepository,
  type ConsultationRow,
} from './consultations.repository';
import { ConsultationsService } from './consultations.service';

const CLINIC_ID = '00000000-0000-4000-8000-00000000000a';
const PATIENT_ID = '00000000-0000-4000-8000-00000000000b';
const CONSULTATION_ID = '00000000-0000-4000-8000-00000000000c';
const NOW = new Date('2026-02-01T10:00:00.000Z');
const CARACAS = 'America/Caracas';

const row: ConsultationRow = {
  id: CONSULTATION_ID,
  clinicId: CLINIC_ID,
  patientId: PATIENT_ID,
  date: '2026-01-15',
  time: '09:15:00',
  isFirst: true,
  weightKg: 70.5,
  heightM: 1.7,
  armCm: null,
  waistCm: 80,
  legCm: null,
  hipCm: null,
  notes: null,
  createdAt: new Date('2026-01-15T10:00:00.000Z'),
  updatedAt: new Date('2026-01-15T10:00:00.000Z'),
  deletedAt: null,
};

describe('ConsultationsService', () => {
  let service: ConsultationsService;
  const repository = {
    findByPatient: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    findOnDate: vi.fn(),
  };
  const patientsService = { assertExists: vi.fn() };
  let now = NOW;

  beforeEach(async () => {
    vi.resetAllMocks();
    now = NOW;
    const moduleRef = await Test.createTestingModule({
      providers: [
        ConsultationsService,
        { provide: ConsultationsRepository, useValue: repository },
        { provide: PatientsService, useValue: patientsService },
        { provide: CLOCK, useValue: { now: () => now } },
      ],
    }).compile();
    service = moduleRef.get(ConsultationsService);
  });

  it('checks the patient belongs to the clinic before listing', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.findByPatient.mockResolvedValue([row]);

    const result = await service.listByPatient(CLINIC_ID, PATIENT_ID);

    expect(patientsService.assertExists).toHaveBeenCalledWith(
      CLINIC_ID,
      PATIENT_ID,
    );
    expect(result).toEqual([
      expect.objectContaining({ id: row.id, weightKg: 70.5 }),
    ]);
    expect(result[0]).not.toHaveProperty('clinicId');
    expect(result[0]).not.toHaveProperty('isFirst');
  });

  it('answers the hour without seconds and the derived type', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.findByPatient.mockResolvedValue([
      { ...row, time: null, isFirst: false },
      row,
    ]);

    const result = await service.listByPatient(CLINIC_ID, PATIENT_ID);

    expect(result.map(({ time, type }) => ({ time, type }))).toEqual([
      { time: null, type: 'follow_up' },
      { time: '09:15', type: 'first' },
    ]);
  });

  it('does not touch consultations of a patient outside the clinic', async () => {
    patientsService.assertExists.mockRejectedValue(new NotFoundException());

    await expect(service.listByPatient(CLINIC_ID, PATIENT_ID)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.create(
        CLINIC_ID,
        PATIENT_ID,
        { date: '2026-01-15', weightKg: 70 },
        CARACAS,
      ),
    ).rejects.toThrow(NotFoundException);
    expect(repository.findByPatient).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('creates the consultation for the clinic and patient', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.create.mockResolvedValue(row);
    const input = { date: '2026-01-15', weightKg: 70.5 };

    await service.create(CLINIC_ID, PATIENT_ID, input, CARACAS);

    expect(repository.create).toHaveBeenCalledWith(
      CLINIC_ID,
      PATIENT_ID,
      input,
    );
  });

  it('updates the consultation and returns the mapped record', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.update.mockResolvedValue(row);
    const input = { date: '2026-01-20', weightKg: 69.5 };

    const result = await service.update(
      CLINIC_ID,
      PATIENT_ID,
      CONSULTATION_ID,
      input,
      CARACAS,
    );

    expect(repository.update).toHaveBeenCalledWith(
      CLINIC_ID,
      PATIENT_ID,
      CONSULTATION_ID,
      input,
    );
    expect(result).toEqual(
      expect.objectContaining({ id: CONSULTATION_ID, weightKg: 70.5 }),
    );
    expect(result).not.toHaveProperty('clinicId');
  });

  it('answers 404 when updating a consultation outside the clinic', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.update.mockResolvedValue(undefined);

    await expect(
      service.update(
        CLINIC_ID,
        PATIENT_ID,
        '00000000-0000-4000-8000-0000000000ff',
        { date: '2026-01-20', weightKg: 69.5 },
        CARACAS,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('does not update when the patient is outside the clinic', async () => {
    patientsService.assertExists.mockRejectedValue(new NotFoundException());

    await expect(
      service.update(
        CLINIC_ID,
        PATIENT_ID,
        CONSULTATION_ID,
        { date: '2026-01-20', weightKg: 69.5 },
        CARACAS,
      ),
    ).rejects.toThrow(NotFoundException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('soft-deletes with the clock time', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.softDelete.mockResolvedValue({ ...row, deletedAt: NOW });

    await service.softDelete(CLINIC_ID, PATIENT_ID, CONSULTATION_ID);

    expect(repository.softDelete).toHaveBeenCalledWith(
      CLINIC_ID,
      PATIENT_ID,
      CONSULTATION_ID,
      NOW,
    );
  });

  it('answers 404 when deleting a consultation outside the clinic', async () => {
    patientsService.assertExists.mockResolvedValue(undefined);
    repository.softDelete.mockResolvedValue(undefined);

    await expect(
      service.softDelete(
        CLINIC_ID,
        PATIENT_ID,
        '00000000-0000-4000-8000-0000000000ff',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('does not delete when the patient is outside the clinic', async () => {
    patientsService.assertExists.mockRejectedValue(new NotFoundException());

    await expect(
      service.softDelete(CLINIC_ID, PATIENT_ID, CONSULTATION_ID),
    ).rejects.toThrow(NotFoundException);
    expect(repository.softDelete).not.toHaveBeenCalled();
  });

  it("lists the day's consultations with the rounded weight change", async () => {
    const patient = {
      id: PATIENT_ID,
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-05-10',
      sex: 'female' as const,
    };
    repository.findOnDate.mockResolvedValue([
      {
        id: CONSULTATION_ID,
        time: '09:15:00',
        isFirst: false,
        weightKg: 69.5,
        previousWeightKg: 70.05,
        patient,
      },
      {
        id: CONSULTATION_ID,
        time: null,
        isFirst: true,
        weightKg: 58.4,
        previousWeightKg: null,
        patient,
      },
    ]);

    const result = await service.listOnDate(CLINIC_ID, '2026-12-04');

    expect(repository.findOnDate).toHaveBeenCalledWith(CLINIC_ID, '2026-12-04');
    expect(result.map((item) => item.weightChangeKg)).toEqual([-0.55, null]);
    expect(result[0]).toEqual({
      id: CONSULTATION_ID,
      time: '09:15',
      type: 'follow_up',
      patient,
      weightKg: 69.5,
      weightChangeKg: -0.55,
    });
    expect(result[1]).toMatchObject({ time: null, type: 'first' });
  });

  describe("the date cannot be after the clinic's today", () => {
    beforeEach(() => {
      patientsService.assertExists.mockResolvedValue(undefined);
      repository.create.mockResolvedValue(row);
      repository.update.mockResolvedValue(row);
    });

    it('rejects tomorrow in Caracas at 23:30 local (03:30 UTC next day)', async () => {
      now = new Date('2026-12-11T03:30:00Z');

      await expect(
        service.create(
          CLINIC_ID,
          PATIENT_ID,
          { date: '2026-12-11', weightKg: 70 },
          CARACAS,
        ),
      ).rejects.toBeInstanceOf(ZodValidationException);
      await expect(
        service.update(
          CLINIC_ID,
          PATIENT_ID,
          CONSULTATION_ID,
          { date: '2026-12-11', weightKg: 70 },
          CARACAS,
        ),
      ).rejects.toBeInstanceOf(ZodValidationException);
      expect(patientsService.assertExists).not.toHaveBeenCalled();
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('accepts the Caracas date at 23:30 local', async () => {
      now = new Date('2026-12-11T03:30:00Z');

      await service.create(
        CLINIC_ID,
        PATIENT_ID,
        { date: '2026-12-10', weightKg: 70 },
        CARACAS,
      );

      expect(repository.create).toHaveBeenCalled();
    });

    it("accepts Auckland's today while UTC is still on the previous day", async () => {
      now = new Date('2026-12-10T12:00:00Z');

      await service.create(
        CLINIC_ID,
        PATIENT_ID,
        { date: '2026-12-11', weightKg: 70 },
        'Pacific/Auckland',
      );

      expect(repository.create).toHaveBeenCalled();
    });
  });
});
