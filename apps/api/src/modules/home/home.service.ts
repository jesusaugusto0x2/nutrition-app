import { Inject, Injectable } from '@nestjs/common';
import type { Home } from '@nutri/schemas';
import { CLOCK, type Clock } from '../../common/clock/clock';
import {
  CLINIC_TIME_ZONE,
  calendarDateIn,
} from '../../common/clock/clinic-date';
import { ConsultationsService } from '../consultations/consultations.service';
import { PatientsService } from '../patients/patients.service';

/**
 * The nutritionist's home screen. It owns no data: it reads through the
 * patients and consultations services, never their repositories.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly patientsService: PatientsService,
    private readonly consultationsService: ConsultationsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async get(clinicId: string): Promise<Home> {
    const date = calendarDateIn(CLINIC_TIME_ZONE, this.clock.now());
    const [todayConsultations, recentPatients, patientCount] =
      await Promise.all([
        this.consultationsService.listOnDate(clinicId, date),
        this.patientsService.listRecentlyViewed(clinicId),
        this.patientsService.count(clinicId),
      ]);
    return {
      date,
      todayConsultations,
      todayCount: todayConsultations.length,
      recentPatients,
      patientCount,
    };
  }
}
