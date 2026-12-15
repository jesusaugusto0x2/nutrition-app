import { createFileRoute } from '@tanstack/react-router';
import { archivedPatientsQueryOptions } from '@/features/patients/api';
import { ArchivedPatients } from '@/features/patients/components/archived-patients';

export const Route = createFileRoute('/_clinic/patients/archivados')({
  // Returns nothing, like the patient list: loader results outlive sign-out.
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(archivedPatientsQueryOptions());
  },
  component: ArchivedPatients,
});
