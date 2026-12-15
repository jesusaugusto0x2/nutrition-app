import {
  patientSchema,
  type Patient,
  type PatientListItem,
  type PatientListStatus,
} from '@nutri/schemas';
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { invalidateConsultationViews } from '@/features/consultations/api';
import { apiClient } from '@/lib/api-client';
import { patientKeys } from './api';

/**
 * Applies the API's answer to the caches before refetching anything: the
 * patient leaves the list they were in at once, so the screen the user lands
 * on never shows them for a moment. Then every view of patients refetches
 * (both lists, profile, portal card, Inicio and the portal).
 */
function movePatient(
  queryClient: QueryClient,
  patient: Patient,
  leaves: PatientListStatus,
) {
  queryClient.setQueriesData<PatientListItem[]>(
    { queryKey: patientKeys.lists(leaves) },
    (items) => items?.filter((item) => item.id !== patient.id),
  );
  queryClient.setQueryData(patientKeys.detail(patient.id), patient);
  // Not awaited: the caller shows its notice now, not after the refetches.
  void invalidateConsultationViews(queryClient);
}

/** Hides the patient without deleting anything (owner or nutritionist). */
export function useArchivePatient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patientId: string) =>
      apiClient.post(
        `/clinic/patients/${patientId}/archive`,
        undefined,
        patientSchema,
      ),
    onSuccess: (patient) => movePatient(queryClient, patient, 'active'),
  });
}

/** Brings an archived patient back with all their records. */
export function useRestorePatient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patientId: string) =>
      apiClient.post(
        `/clinic/patients/${patientId}/restore`,
        undefined,
        patientSchema,
      ),
    onSuccess: (patient) => movePatient(queryClient, patient, 'archived'),
  });
}
