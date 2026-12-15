import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  type Consultation,
  portalMeSchema,
  portalProgressSchema,
} from '@nutri/schemas';
import { ConsultationsService } from '../consultations/consultations.service';
import type { PortalGrant } from './patient-access.repository';
import { PatientAccessService } from './patient-access.service';
import { PortalService } from './portal.service';

const USER_ID = '00000000-0000-4000-8000-000000000003';
const GRANT: PortalGrant = {
  accessId: '00000000-0000-4000-8000-000000000020',
  patientId: '00000000-0000-4000-8000-000000000010',
  clinicId: '00000000-0000-4000-8000-000000000001',
};
const OTHER_PATIENT_ID = '00000000-0000-4000-8000-000000000011';

// What the clinic API returns for a consultation: it includes the internal
// notes, which the portal must never show.
const CLINIC_CONSULTATION: Consultation = {
  id: '00000000-0000-4000-8000-000000000030',
  patientId: GRANT.patientId,
  date: '2026-06-02',
  time: '09:15',
  type: 'first',
  weightKg: 66.9,
  heightM: 1.62,
  armCm: 28,
  waistCm: 80,
  legCm: null,
  hipCm: 98,
  notes: 'Internal: suspected eating disorder, talk to the family',
  createdAt: '2026-06-02T10:00:00.000Z',
  updatedAt: '2026-06-02T10:00:00.000Z',
};

const SHAREABLE_CONSULTATION_KEYS = [
  'armCm',
  'date',
  'heightM',
  'hipCm',
  'id',
  'legCm',
  'waistCm',
  'weightKg',
];

describe('PortalService', () => {
  const patientAccessService = {
    listProfiles: vi.fn(),
    recordAccess: vi.fn(),
  };
  const consultationsService = { listByPatient: vi.fn() };
  let service: PortalService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PortalService,
        { provide: PatientAccessService, useValue: patientAccessService },
        { provide: ConsultationsService, useValue: consultationsService },
      ],
    }).compile();
    service = moduleRef.get(PortalService);
  });

  describe('getProgress', () => {
    it("reads the granted patient's consultations in the grant's clinic", async () => {
      consultationsService.listByPatient.mockResolvedValue([
        CLINIC_CONSULTATION,
      ]);

      await service.getProgress([GRANT], GRANT.patientId);

      expect(consultationsService.listByPatient).toHaveBeenCalledWith(
        GRANT.clinicId,
        GRANT.patientId,
      );
      expect(patientAccessService.recordAccess).toHaveBeenCalledWith(
        GRANT.accessId,
      );
    });

    it('never exposes consultation notes or other non-shareable fields', async () => {
      consultationsService.listByPatient.mockResolvedValue([
        CLINIC_CONSULTATION,
      ]);

      const progress = await service.getProgress([GRANT], GRANT.patientId);
      // What `@ZodSerializerDto(PortalProgressDto)` sends.
      const serialized = portalProgressSchema.parse(progress);

      for (const output of [progress, serialized]) {
        expect(Object.keys(output).sort()).toEqual([
          'consultations',
          'patientId',
        ]);
        expect(Object.keys(output.consultations[0]).sort()).toEqual(
          SHAREABLE_CONSULTATION_KEYS,
        );
        expect(JSON.stringify(output)).not.toContain('Internal');
      }
    });

    it('treats a patient outside the grants as missing', async () => {
      await expect(
        service.getProgress([GRANT], OTHER_PATIENT_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(consultationsService.listByPatient).not.toHaveBeenCalled();
      expect(patientAccessService.recordAccess).not.toHaveBeenCalled();
    });

    it('treats any patient as missing without grants', async () => {
      await expect(
        service.getProgress([], GRANT.patientId),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(consultationsService.listByPatient).not.toHaveBeenCalled();
    });

    it('does not record an access when the patient turns out to be missing', async () => {
      consultationsService.listByPatient.mockRejectedValue(
        new NotFoundException('Patient not found'),
      );

      await expect(
        service.getProgress([GRANT], GRANT.patientId),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(patientAccessService.recordAccess).not.toHaveBeenCalled();
    });
  });

  describe('getMe', () => {
    it("returns the user's profiles, serialized without extra fields", async () => {
      const profile = {
        patientId: GRANT.patientId,
        firstName: 'Laura',
        lastName: 'Méndez',
        birthDate: '1992-03-10',
        relationship: 'self',
        clinicName: 'Nutrición Rojas',
        timeZone: 'America/Caracas',
        invitedByName: 'Carmen Rojas',
      };
      patientAccessService.listProfiles.mockResolvedValue([
        { ...profile, phone: '0414-555-0132', clinicId: GRANT.clinicId },
      ]);

      const me = await service.getMe(USER_ID);

      expect(patientAccessService.listProfiles).toHaveBeenCalledWith(USER_ID);
      expect(portalMeSchema.parse(me)).toEqual({ profiles: [profile] });
    });
  });
});
