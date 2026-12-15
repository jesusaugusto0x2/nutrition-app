import {
  consultationSchema,
  type CreateConsultationInput,
  type UpdateConsultationInput,
} from '@nutri/schemas';
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import { apiClient } from '@/lib/api-client';
import { homeKeys } from '@/features/home/api';
import { patientKeys } from '@/features/patients/api';
import { portalKeys } from '@/features/portal/api';

export const consultationKeys = {
  byPatient: (patientId: string) =>
    ['patients', patientId, 'consultations'] as const,
};

/** Consultations of a patient, most recent first. */
export function consultationsQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: consultationKeys.byPatient(patientId),
    queryFn: () =>
      apiClient.get(
        `/clinic/patients/${patientId}/consultations`,
        z.array(consultationSchema),
      ),
  });
}

/**
 * Every cache that shows consultations: `patientKeys.all` (the consultation
 * keys nest under it, and the list and profile build weight summaries from
 * them), Inicio's today list, and the portal, which the same account may
 * also use as a guardian. Active queries refetch; the rest refetch when
 * shown again. Archiving and restoring a patient changes the same caches.
 */
export function invalidateConsultationViews(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: patientKeys.all }),
    queryClient.invalidateQueries({ queryKey: homeKeys.all }),
    queryClient.invalidateQueries({ queryKey: portalKeys.all }),
  ]);
}

export function useCreateConsultation(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateConsultationInput) =>
      apiClient.post(
        `/clinic/patients/${patientId}/consultations`,
        body,
        consultationSchema,
      ),
    onSuccess: () => invalidateConsultationViews(queryClient),
  });
}

export function useUpdateConsultation(
  patientId: string,
  consultationId: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateConsultationInput) =>
      apiClient.patch(
        `/clinic/patients/${patientId}/consultations/${consultationId}`,
        body,
        consultationSchema,
      ),
    onSuccess: () => invalidateConsultationViews(queryClient),
  });
}

/**
 * Soft-deletes the consultation (`DELETE`, 204). The API has no restore
 * endpoint, so there is no undo. `onSuccess` resolves after the active
 * queries refetched: the caller navigates only once the profile's data no
 * longer has the consultation.
 */
export function useDeleteConsultation(
  patientId: string,
  consultationId: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiClient.delete(
        `/clinic/patients/${patientId}/consultations/${consultationId}`,
      ),
    onSuccess: () => invalidateConsultationViews(queryClient),
  });
}
