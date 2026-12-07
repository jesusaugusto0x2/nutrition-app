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
    // Started, not awaited: the portal access card shows its own loading and
    // error states, so it must neither take the summary down nor hold it up
    // (a failing request is retried for ~3 s before giving up).
    void context.queryClient.prefetchQuery(
      portalAccessQueryOptions(params.patientId),
    );
    void context.queryClient.prefetchQuery(
      portalInvitationQueryOptions(params.patientId),
    );
    // The parent layout already validated the patient and preloaded the
    // detail; here we only add what Resumen renders.
    await Promise.all([
      context.queryClient.ensureQueryData(
        consultationsQueryOptions(params.patientId),
      ),
      context.queryClient.ensureQueryData(
        nutritionHistoryQueryOptions(params.patientId),
      ),
    ]);
  },
  component: PatientProfileRoute,
});

function PatientProfileRoute() {
  const { patientId } = Route.useParams();
  return <PatientProfile patientId={patientId} />;
}
