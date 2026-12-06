import { portalMeSchema, portalProgressSchema } from '@nutri/schemas';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { resolveActiveProfile } from './profiles';

/*
 * Portal reads. Sign-out clears the whole query cache, so nothing of one
 * account's profiles survives into the next session.
 */
export const portalKeys = {
  all: ['portal'] as const,
  me: ['portal', 'me'] as const,
  progress: (patientId: string) =>
    ['portal', 'patients', patientId, 'progress'] as const,
};

/** The caller's profiles (one per active grant), oldest first. */
export function portalMeQueryOptions() {
  return queryOptions({
    queryKey: portalKeys.me,
    queryFn: () => apiClient.get('/portal/me', portalMeSchema),
  });
}

/** Read-only consultations of one profile, most recent first. */
export function portalProgressQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: portalKeys.progress(patientId),
    queryFn: () =>
      apiClient.get(
        `/portal/patients/${patientId}/progress`,
        portalProgressSchema,
      ),
  });
}

/**
 * For route loaders: caches the profiles and the progress of the profile
 * `?patient=` resolves to. Returns nothing, so no data is kept in the
 * router's own cache.
 */
export async function prefetchActiveProgress(
  queryClient: QueryClient,
  requestedId: string | undefined,
): Promise<void> {
  const { profiles } = await queryClient.ensureQueryData(
    portalMeQueryOptions(),
  );
  const active = resolveActiveProfile(profiles, requestedId);
  if (active) {
    await queryClient.ensureQueryData(
      portalProgressQueryOptions(active.patientId),
    );
  }
}
