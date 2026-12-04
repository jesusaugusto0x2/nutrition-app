import { homeSchema } from '@nutri/schemas';
import { queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export const homeKeys = {
  all: ['home'] as const,
};

/** `GET /api/clinic/home`: today's consultations and recently viewed. */
export function homeQueryOptions() {
  return queryOptions({
    queryKey: homeKeys.all,
    queryFn: () => apiClient.get('/clinic/home', homeSchema),
  });
}

/**
 * Tells the API a profile was opened, for «Vistos recientemente». Best
 * effort: a failure only means the list misses this visit, so it resolves
 * `false` instead of interrupting the profile.
 */
export async function recordPatientView(patientId: string): Promise<boolean> {
  try {
    await apiClient.postEmpty(`/clinic/patients/${patientId}/views`);
    return true;
  } catch {
    return false;
  }
}
