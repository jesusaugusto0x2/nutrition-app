import { noteSchema, type CreateNoteInput } from '@nutri/schemas';
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import { apiClient } from '@/lib/api-client';

export const noteKeys = {
  byPatient: (patientId: string) => ['patients', patientId, 'notes'] as const,
};

/**
 * Internal notes of a patient, most recent first (the API orders them;
 * this query only renders what it returns). Notes are clinic-only and
 * never reach the portal.
 */
export function notesQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: noteKeys.byPatient(patientId),
    queryFn: () =>
      apiClient.get(`/clinic/patients/${patientId}/notes`, z.array(noteSchema)),
  });
}

/** After a write the list refetches; the new note shows on top. */
export function useCreateNote(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateNoteInput) =>
      apiClient.post(`/clinic/patients/${patientId}/notes`, body, noteSchema),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: noteKeys.byPatient(patientId),
      }),
  });
}

/** Soft delete server-side; the refetched list no longer shows the note. */
export function useDeleteNote(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) =>
      apiClient.delete(`/clinic/patients/${patientId}/notes/${noteId}`),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: noteKeys.byPatient(patientId),
      }),
  });
}
