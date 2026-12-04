import { createFileRoute } from '@tanstack/react-router';
import { consultationsQueryOptions } from '@/features/consultations/api';
import { MeasurementsTab } from '@/features/consultations/components/measurements-tab';
import { PatientShell } from '@/features/patients/components/patient-shell';

export const Route = createFileRoute(
  '/_clinic/patients/$patientId/control-medidas',
)({
  loader: ({ context, params }) =>
    // The parent layout already validated the patient; here we add what
    // Control de medidas renders.
    context.queryClient.ensureQueryData(
      consultationsQueryOptions(params.patientId),
    ),
  component: MeasurementsPage,
});

function MeasurementsPage() {
  const { patientId } = Route.useParams();
  return (
    <PatientShell patientId={patientId} active="measurements">
      <MeasurementsTab patientId={patientId} />
    </PatientShell>
  );
}
