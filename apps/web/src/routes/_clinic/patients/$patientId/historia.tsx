import { createFileRoute } from '@tanstack/react-router';
import { NutritionHistoryTab } from '@/features/nutrition-history/components/nutrition-history-tab';
import { nutritionHistoryQueryOptions } from '@/features/nutrition-history/api';
import { PatientShell } from '@/features/patients/components/patient-shell';

export const Route = createFileRoute('/_clinic/patients/$patientId/historia')({
  loader: async ({ context, params }) => {
    // The parent layout already validated the patient; here we add what
    // Historia nutricional renders.
    await context.queryClient.ensureQueryData(
      nutritionHistoryQueryOptions(params.patientId),
    );
  },
  component: HistoryPage,
});

function HistoryPage() {
  const { patientId } = Route.useParams();
  return (
    <PatientShell patientId={patientId} active="history">
      <NutritionHistoryTab patientId={patientId} />
    </PatientShell>
  );
}
