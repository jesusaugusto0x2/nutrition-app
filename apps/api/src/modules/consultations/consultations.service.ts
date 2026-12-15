import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  Consultation,
  CreateConsultationInput,
  HomeTodayConsultation,
  UpdateConsultationInput,
} from '@nutri/schemas';
import {
  assertNotAfterClinicToday,
  clinicToday,
} from '../../common/clock/clinic-today';
import { CLOCK, type Clock } from '../../common/clock/clock';
import { PatientsService } from '../patients/patients.service';
import {
  toConsultation,
  toHomeTodayConsultation,
} from './consultations.mapper';
import { ConsultationsRepository } from './consultations.repository';

@Injectable()
export class ConsultationsService {
  constructor(
    private readonly consultationsRepository: ConsultationsRepository,
    // Cross-module access goes through the exported service, never through
    // PatientsRepository.
    private readonly patientsService: PatientsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async listByPatient(
    clinicId: string,
    patientId: string,
  ): Promise<Consultation[]> {
    await this.patientsService.assertExists(clinicId, patientId);
    const rows = await this.consultationsRepository.findByPatient(
      clinicId,
      patientId,
    );
    return rows.map(toConsultation);
  }

  /**
   * For the home screen: the clinic's consultations on `date`, by hour and
   * then those without one, with each patient's type and weight change.
   */
  async listOnDate(
    clinicId: string,
    date: string,
  ): Promise<HomeTodayConsultation[]> {
    const rows = await this.consultationsRepository.findOnDate(clinicId, date);
    return rows.map(toHomeTodayConsultation);
  }

  /** `timeZone` is the clinic's: the date cannot be after its «today». */
  async create(
    clinicId: string,
    patientId: string,
    input: CreateConsultationInput,
    timeZone: string,
  ): Promise<Consultation> {
    this.assertDateNotInFuture(input.date, timeZone);
    await this.patientsService.assertExists(clinicId, patientId);
    const row = await this.consultationsRepository.create(
      clinicId,
      patientId,
      input,
    );
    return toConsultation(row);
  }

  async update(
    clinicId: string,
    patientId: string,
    consultationId: string,
    input: UpdateConsultationInput,
    timeZone: string,
  ): Promise<Consultation> {
    this.assertDateNotInFuture(input.date, timeZone);
    await this.patientsService.assertExists(clinicId, patientId);
    const row = await this.consultationsRepository.update(
      clinicId,
      patientId,
      consultationId,
      input,
    );
    if (!row) {
      throw consultationNotFound();
    }
    return toConsultation(row);
  }

  async softDelete(
    clinicId: string,
    patientId: string,
    consultationId: string,
  ): Promise<void> {
    await this.patientsService.assertExists(clinicId, patientId);
    const row = await this.consultationsRepository.softDelete(
      clinicId,
      patientId,
      consultationId,
      this.clock.now(),
    );
    if (!row) {
      throw consultationNotFound();
    }
  }

  // Checked before the patient lookup, as the schema rule it completes was:
  // a 400 for a bad date never depends on whether the patient exists.
  private assertDateNotInFuture(date: string, timeZone: string): void {
    assertNotAfterClinicToday(date, clinicToday(this.clock, timeZone), [
      'date',
    ]);
  }
}

// Same response whether the consultation does not exist, is soft-deleted or
// belongs to another clinic, so ids from other clinics cannot be probed.
function consultationNotFound(): NotFoundException {
  return new NotFoundException('Consultation not found');
}
