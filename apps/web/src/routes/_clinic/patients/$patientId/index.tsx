import { createFileRoute } from '@tanstack/react-router';
import { consultationsQueryOptions } from '@/features/consultations/api';
import { nutritionHistoryQueryOptions } from '@/features/nutrition-history/api';
import { PatientProfile } from '@/features/patients/components/patient-profile';
import {
  portalAccessQueryOptions,
  portalInvitationQueryOptions,
} from '@/features/portal-access/api';

export const Route = createFileRoute('/_clinic/patients/$patientId/')({
  loader: async ({ context, params }) => {
    // The parent layout already validated the patient and preloaded the
    // detail; here we only add what Resumen renders.
    await Promise.all([
      context.queryClient.ensureQueryData(
        consultationsQueryOptions(params.patientId),
      ),
      context.queryClient.ensureQueryData(
        nutritionHistoryQueryOptions(params.patientId),
      ),
      // Prefetch, not ensure: the portal access card handles its own
      // failure and must not take the whole summary down with it.
      context.queryClient.prefetchQuery(
        portalAccessQueryOptions(params.patientId),
      ),
      context.queryClient.prefetchQuery(
        portalInvitationQueryOptions(params.patientId),
      ),
    ]);
  },
  component: PatientProfileRoute,
});

function PatientProfileRoute() {
  const { patientId } = Route.useParams();
  return <PatientProfile patientId={patientId} />;
}
