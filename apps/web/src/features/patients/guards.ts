import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { patientQueryOptions } from './api';

/**
 * Loader guard of the forms that write to a patient's record. Archived
 * patients are only to read (#130): a saved or typed link to one of their
 * forms lands on the profile, which says so and offers «Restaurar».
 */
export async function requireActivePatient(
  queryClient: QueryClient,
  patientId: string,
): Promise<void> {
  const patient = await queryClient.ensureQueryData(
    patientQueryOptions(patientId),
  );
  if (patient.archivedAt !== null) {
    throw redirect({
      to: '/patients/$patientId',
      params: { patientId },
      replace: true,
    });
  }
}
