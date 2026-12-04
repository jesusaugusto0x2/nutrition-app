import { useSuspenseQuery } from '@tanstack/react-query';
import { patientQueryOptions } from '@/features/patients/api';
import { nutritionHistoryQueryOptions } from '../api';
import { HistoryForm } from './history-form';

/** Historia nutricional tab: the patient's history form, empty until saved. */
export function NutritionHistoryTab({ patientId }: { patientId: string }) {
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId));
  const {
    data: { history },
  } = useSuspenseQuery(nutritionHistoryQueryOptions(patientId));
  return <HistoryForm patient={patient} history={history} />;
}
