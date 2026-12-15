import {
  patientListItemSchema,
  patientSchema,
  type CreatePatientInput,
  type PatientListStatus,
  type UpdatePatientInput,
} from '@nutri/schemas';
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { z } from 'zod';
import { apiClient } from '@/lib/api-client';

export const patientKeys = {
  all: ['patients'] as const,
  detail: (patientId: string) => [...patientKeys.all, patientId] as const,
  /** Every search of one list: the everyday one or «Archivados» (#130). */
  lists: (status: PatientListStatus) =>
    [...patientKeys.all, 'list', status] as const,
  list: (q?: string, status: PatientListStatus = 'active') =>
    [...patientKeys.lists(status), { q }] as const,
};

/**
 * The clinic's patients with their weight summary, most recent consultation
 * first (the API's default order). `q` filters by name on the server, which
 * ignores case and accents; omit it for the whole list.
 */
export function patientListQueryOptions(q?: string) {
  const search = q ? `?${new URLSearchParams({ q })}` : '';
  return queryOptions({
    queryKey: patientKeys.list(q),
    queryFn: () =>
      apiClient.get(
        `/clinic/patients${search}`,
        z.array(patientListItemSchema),
      ),
  });
}

/** Archived patients, for the «Archivados» view and its count (#130). */
export function archivedPatientsQueryOptions() {
  return queryOptions({
    queryKey: patientKeys.list(undefined, 'archived'),
    queryFn: () =>
      apiClient.get(
        '/clinic/patients?status=archived',
        z.array(patientListItemSchema),
      ),
  });
}

export function patientQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: patientKeys.detail(patientId),
    queryFn: () =>
      apiClient.get(`/clinic/patients/${patientId}`, patientSchema),
  });
}

/**
 * Whether the profile is only to read. The web never edits an archived
 * patient: restore them first (docs/patients.md, #130).
 */
export function useIsPatientArchived(patientId: string): boolean {
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId));
  return patient.archivedAt !== null;
}

/** Both writes invalidate every patients query: the detail key is nested
 * under `all`, so the list and any open profile refetch. */
export function useCreatePatient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePatientInput) =>
      apiClient.post('/clinic/patients', body, patientSchema),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: patientKeys.all }),
  });
}

export function useUpdatePatient(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePatientInput) =>
      apiClient.patch(`/clinic/patients/${patientId}`, body, patientSchema),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: patientKeys.all }),
  });
}
