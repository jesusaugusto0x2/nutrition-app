import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type MembershipRole,
  RECENT_PATIENTS_LIMIT,
  type CreatePatientInput,
  type HomeRecentPatient,
  type Patient,
  type PatientListItem,
  type PatientListQuery,
  type UpdatePatientInput,
} from '@nutri/schemas';
import {
  assertNotAfterClinicToday,
  clinicToday,
} from '../../common/clock/clinic-today';
import { CLOCK, type Clock } from '../../common/clock/clock';
import { ClinicsService } from '../clinics/clinics.service';
import {
  toHomeRecentPatient,
  toPatient,
  toPatientListItem,
} from './patients.mapper';
import { PatientsRepository } from './patients.repository';

/**
 * Roles that may archive and restore a patient: the same as portal access
 * (D9). Assistants only see the state.
 */
const ARCHIVE_ROLES: readonly MembershipRole[] = ['owner', 'nutritionist'];

@Injectable()
export class PatientsService {
  constructor(
    private readonly patientsRepository: PatientsRepository,
    // Cross-module access goes through exported services only.
    private readonly clinicsService: ClinicsService,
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

  /** `timeZone` is the clinic's: the birth date cannot be after its «today». */
  async create(
    clinicId: string,
    input: CreatePatientInput,
    timeZone: string,
  ): Promise<Patient> {
    this.assertBirthDateNotInFuture(input.birthDate, timeZone);
    return toPatient(await this.patientsRepository.create(clinicId, input));
  }

  async update(
    clinicId: string,
    patientId: string,
    input: UpdatePatientInput,
    timeZone: string,
  ): Promise<Patient> {
    this.assertBirthDateNotInFuture(input.birthDate, timeZone);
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
   * Hides the patient from the list, search, home and portal without
   * deleting anything; `restore` brings them back. Idempotent. Owners and
   * nutritionists only, checked before anything about the patient so a 403
   * reveals nothing about it.
   */
  async archive(
    clinicId: string,
    userId: string,
    patientId: string,
  ): Promise<Patient> {
    return this.setArchived(clinicId, userId, patientId, this.clock.now());
  }

  /** Undoes `archive`. Idempotent; same roles. */
  async restore(
    clinicId: string,
    userId: string,
    patientId: string,
  ): Promise<Patient> {
    return this.setArchived(clinicId, userId, patientId, null);
  }

  private async setArchived(
    clinicId: string,
    userId: string,
    patientId: string,
    archivedAt: Date | null,
  ): Promise<Patient> {
    const role = await this.clinicsService.findRoleInClinic(userId, clinicId);
    if (!role || !ARCHIVE_ROLES.includes(role)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only owners and nutritionists archive or restore patients',
      });
    }
    const row = await this.patientsRepository.setArchived(
      clinicId,
      patientId,
      archivedAt,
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

  // Before any lookup, like the schema rule it completes.
  private assertBirthDateNotInFuture(
    birthDate: string | undefined,
    timeZone: string,
  ): void {
    if (birthDate !== undefined) {
      assertNotAfterClinicToday(birthDate, clinicToday(this.clock, timeZone), [
        'birthDate',
      ]);
    }
  }
}

// Same response whether the patient does not exist or belongs to another
// clinic, so ids from other clinics cannot be probed.
function patientNotFound(): NotFoundException {
  return new NotFoundException('Patient not found');
}
