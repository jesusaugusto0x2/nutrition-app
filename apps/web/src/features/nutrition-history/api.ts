import {
  nutritionHistorySchema,
  patientNutritionHistorySchema,
  type UpsertNutritionHistoryInput,
} from '@nutri/schemas';
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export const nutritionHistoryKeys = {
  byPatient: (patientId: string) =>
    ['patients', patientId, 'nutrition-history'] as const,
};

/**
 * The patient's nutrition history: `{ history: null }` until the first
 * save, so «not filled yet» never looks like a missing patient (404).
 */
export function nutritionHistoryQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: nutritionHistoryKeys.byPatient(patientId),
    queryFn: () =>
      apiClient.get(
        `/clinic/patients/${patientId}/history`,
        patientNutritionHistorySchema,
      ),
  });
}

/**
 * Creates or replaces the whole history. The saved history goes straight
 * into the cache, so the summary's diagnoses update without a refetch.
 */
export function useSaveNutritionHistory(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpsertNutritionHistoryInput) =>
      apiClient.put(
        `/clinic/patients/${patientId}/history`,
        body,
        nutritionHistorySchema,
      ),
    onSuccess: (history) =>
      queryClient.setQueryData(nutritionHistoryKeys.byPatient(patientId), {
        history,
      }),
  });
}
