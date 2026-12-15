import { useSuspenseQuery } from '@tanstack/react-query';
import { patientQueryOptions } from '@/features/patients/api';
import { nutritionHistoryQueryOptions } from '../api';
import { HistoryForm } from './history-form';
import { HistoryReadOnly } from './history-read-only';

/**
 * Historia nutricional tab: the patient's history form, empty until saved.
 * An archived patient's history is only to read (#130).
 */
export function NutritionHistoryTab({ patientId }: { patientId: string }) {
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId));
  const {
    data: { history },
  } = useSuspenseQuery(nutritionHistoryQueryOptions(patientId));
  if (patient.archivedAt !== null) {
    return <HistoryReadOnly patient={patient} history={history} />;
  }
  return <HistoryForm patient={patient} history={history} />;
}
