import type { Consultation, HomeTodayConsultation } from '@nutri/schemas';
import type {
  ConsultationRow,
  DayConsultationRow,
} from './consultations.repository';

/** Maps a database row to the API shape. Internal columns are not exposed. */
export function toConsultation(row: ConsultationRow): Consultation {
  return {
    id: row.id,
    patientId: row.patientId,
    date: row.date,
    weightKg: row.weightKg,
    heightM: row.heightM,
    armCm: row.armCm,
    waistCm: row.waistCm,
    legCm: row.legCm,
    hipCm: row.hipCm,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * A consultation of the day for the home screen. The change is rounded to two
 * decimals: it is a difference of two-decimal weights, and float arithmetic
 * leaks otherwise (69.5 - 70.05 is -0.54999...).
 */
export function toHomeTodayConsultation(
  row: DayConsultationRow,
): HomeTodayConsultation {
  return {
    id: row.id,
    patient: row.patient,
    weightKg: row.weightKg,
    weightChangeKg:
      row.previousWeightKg === null
        ? null
        : Math.round((row.weightKg - row.previousWeightKg) * 100) / 100,
  };
}
