import { Test } from '@nestjs/testing';
import { CLOCK } from '../../common/clock/clock';
import { ConsultationsService } from '../consultations/consultations.service';
import { PatientsService } from '../patients/patients.service';
import { HomeService } from './home.service';

const CLINIC_ID = '00000000-0000-4000-8000-00000000000a';

const patient = {
  id: '00000000-0000-4000-8000-00000000000b',
  firstName: 'Ana',
  lastName: 'Pérez',
  birthDate: '1990-05-10',
  sex: 'female' as const,
};

describe('HomeService', () => {
  let service: HomeService;
  let now: Date;
  const patientsService = { listRecentlyViewed: vi.fn(), count: vi.fn() };
  const consultationsService = { listOnDate: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    patientsService.listRecentlyViewed.mockResolvedValue([]);
    patientsService.count.mockResolvedValue(0);
    consultationsService.listOnDate.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      providers: [
        HomeService,
        { provide: PatientsService, useValue: patientsService },
        { provide: ConsultationsService, useValue: consultationsService },
        { provide: CLOCK, useValue: { now: () => now } },
      ],
    }).compile();
    service = moduleRef.get(HomeService);
  });

  it("builds today's list for the date in Caracas, not in UTC", async () => {
    // 01:00 UTC on the 5th is still 21:00 on the 4th in Caracas.
    now = new Date('2026-12-05T01:00:00.000Z');

    const result = await service.get(CLINIC_ID);

    expect(result.date).toBe('2026-12-04');
    expect(consultationsService.listOnDate).toHaveBeenCalledWith(
      CLINIC_ID,
      '2026-12-04',
    );
  });

  it('scopes every read to the clinic and counts the day', async () => {
    now = new Date('2026-12-04T15:00:00.000Z');
    const consultation = {
      id: '00000000-0000-4000-8000-00000000000c',
      patient,
      weightKg: 58.4,
      weightChangeKg: 1.3,
    };
    consultationsService.listOnDate.mockResolvedValue([
      consultation,
      consultation,
    ]);
    patientsService.listRecentlyViewed.mockResolvedValue([
      { ...patient, lastConsultationDate: '2026-12-04' },
    ]);
    patientsService.count.mockResolvedValue(7);

    const result = await service.get(CLINIC_ID);

    expect(patientsService.listRecentlyViewed).toHaveBeenCalledWith(CLINIC_ID);
    expect(patientsService.count).toHaveBeenCalledWith(CLINIC_ID);
    expect(result).toEqual({
      date: '2026-12-04',
      todayConsultations: [consultation, consultation],
      todayCount: 2,
      recentPatients: [{ ...patient, lastConsultationDate: '2026-12-04' }],
      patientCount: 7,
    });
  });
});
