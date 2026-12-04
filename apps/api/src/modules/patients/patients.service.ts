import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  RECENT_PATIENTS_LIMIT,
  type CreatePatientInput,
  type HomeRecentPatient,
  type Patient,
  type PatientListItem,
  type PatientListQuery,
  type UpdatePatientInput,
} from '@nutri/schemas';
import { CLOCK, type Clock } from '../../common/clock/clock';
import {
  toHomeRecentPatient,
  toPatient,
  toPatientListItem,
} from './patients.mapper';
import { PatientsRepository } from './patients.repository';

@Injectable()
export class PatientsService {
  constructor(
    private readonly patientsRepository: PatientsRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(
    clinicId: string,
    query: PatientListQuery,
  ): Promise<PatientListItem[]> {
    const rows = await this.patientsRepository.findList(clinicId, query);
    return rows.map(toPatientListItem);
  }

  async getById(clinicId: string, patientId: string): Promise<Patient> {
    const row = await this.patientsRepository.findById(clinicId, patientId);
    if (!row) {
      throw patientNotFound();
    }
    return toPatient(row);
  }

  /**
   * Records that someone in the clinic opened the patient's profile, for the
   * home screen's recently viewed list.
   */
  async recordView(clinicId: string, patientId: string): Promise<void> {
    const found = await this.patientsRepository.markViewed(
      clinicId,
      patientId,
      this.clock.now(),
    );
    if (!found) {
      throw patientNotFound();
    }
  }

  /** For the home screen: the latest opened profiles, newest first. */
  async listRecentlyViewed(clinicId: string): Promise<HomeRecentPatient[]> {
    const rows = await this.patientsRepository.findRecentlyViewed(
      clinicId,
      RECENT_PATIENTS_LIMIT,
    );
    return rows.map(toHomeRecentPatient);
  }

  /** For the home screen: how many patients the clinic has. */
  count(clinicId: string): Promise<number> {
    return this.patientsRepository.count(clinicId);
  }

  async create(clinicId: string, input: CreatePatientInput): Promise<Patient> {
    return toPatient(await this.patientsRepository.create(clinicId, input));
  }

  async update(
    clinicId: string,
    patientId: string,
    input: UpdatePatientInput,
  ): Promise<Patient> {
    const row = await this.patientsRepository.update(
      clinicId,
      patientId,
      input,
    );
    if (!row) {
      throw patientNotFound();
    }
    return toPatient(row);
  }

  /**
   * For other modules: throws NotFoundException unless the patient exists, is
   * not deleted and belongs to the clinic.
   */
  async assertExists(clinicId: string, patientId: string): Promise<void> {
    const row = await this.patientsRepository.findById(clinicId, patientId);
    if (!row) {
      throw patientNotFound();
    }
  }
}

// Same response whether the patient does not exist or belongs to another
// clinic, so ids from other clinics cannot be probed.
function patientNotFound(): NotFoundException {
  return new NotFoundException('Patient not found');
}
