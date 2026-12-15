import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AntecedentKey,
  PatientNutritionHistory,
  UpsertNutritionHistoryInput,
  NutritionHistory,
} from '@nutri/schemas';
import { isAntecedentApplicable } from '@nutri/utils';
import {
  assertNotAfterClinicToday,
  clinicToday,
  validationError,
} from '../../common/clock/clinic-today';
import { CLOCK, type Clock } from '../../common/clock/clock';
import type { StoredAntecedents } from '../../database/schema';
import { PatientsService } from '../patients/patients.service';
import { toNutritionHistory } from './nutrition-history.mapper';
import { NutritionHistoryRepository } from './nutrition-history.repository';

@Injectable()
export class NutritionHistoryService {
  constructor(
    private readonly repository: NutritionHistoryRepository,
    // Cross-module access goes through the exported service, never through
    // PatientsRepository. getById also answers 404 for another clinic.
    private readonly patientsService: PatientsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async getByPatient(
    clinicId: string,
    patientId: string,
  ): Promise<PatientNutritionHistory> {
    const patient = await this.patientsService.getById(clinicId, patientId);
    const row = await this.repository.findByPatient(clinicId, patientId);
    return { history: row ? toNutritionHistory(row, patient) : null };
  }

  /**
   * Creates or replaces the patient's history. Rules that need the patient
   * (and so cannot live in the shared schema) answer like schema errors:
   * 400 `VALIDATION_ERROR` with the offending field in `details`.
   * - The history date cannot be after the clinic's «today» (in `timeZone`,
   *   the clinic's zone) nor before the patient's birth date.
   * - An antecedent that does not apply to the patient (by sex and age on
   *   the history date) cannot be answered yes or no; `unanswered` is
   *   accepted and dropped, so a form may send every key it knows.
   */
  async upsert(
    clinicId: string,
    patientId: string,
    input: UpsertNutritionHistoryInput,
    timeZone: string,
  ): Promise<NutritionHistory> {
    // Before the lookup, like the schema rule it completes.
    assertNotAfterClinicToday(
      input.historyDate,
      clinicToday(this.clock, timeZone),
      ['historyDate'],
    );
    const patient = await this.patientsService.getById(clinicId, patientId);

    if (input.historyDate < patient.birthDate) {
      throw validationError(
        ['historyDate'],
        'History date cannot be before the birth date',
      );
    }

    const antecedents: StoredAntecedents = {};
    for (const [key, answer] of Object.entries(input.antecedents) as [
      AntecedentKey,
      (typeof input.antecedents)[AntecedentKey],
    ][]) {
      if (answer === undefined || answer === 'unanswered') {
        continue;
      }
      if (!isAntecedentApplicable(key, patient, input.historyDate)) {
        throw validationError(
          ['antecedents', key],
          'Antecedent does not apply to this patient',
        );
      }
      antecedents[key] = answer;
    }

    const row = await this.repository.upsert(clinicId, patientId, {
      historyDate: input.historyDate,
      weightKg: input.weightKg ?? null,
      heightM: input.heightM ?? null,
      guide: input.guide ?? null,
      clinicalDiagnosis: input.clinicalDiagnosis ?? null,
      nutritionalDiagnosis: input.nutritionalDiagnosis ?? null,
      antecedents,
      otherPathologies: input.otherPathologies,
      observations: input.observations ?? null,
    });
    if (!row) {
      // Only reachable if the patient moved clinics between both queries.
      throw new NotFoundException('Patient not found');
    }
    return toNutritionHistory(row, patient);
  }
}
