import { Inject, Injectable } from '@nestjs/common';
import type { Home } from '@nutri/schemas';
import { CLOCK, type Clock } from '../../common/clock/clock';
import { clinicToday } from '../../common/clock/clinic-today';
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

  /** `timeZone` is the clinic's: «today» is the date there now. */
  async get(clinicId: string, timeZone: string): Promise<Home> {
    const date = clinicToday(this.clock, timeZone);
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
