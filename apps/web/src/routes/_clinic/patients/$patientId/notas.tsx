import { createFileRoute } from '@tanstack/react-router';
import { notesQueryOptions } from '@/features/notes/api';
import { NotesTab } from '@/features/notes/components/notes-tab';
import { PatientShell } from '@/features/patients/components/patient-shell';

export const Route = createFileRoute('/_clinic/patients/$patientId/notas')({
  loader: ({ context, params }) =>
    // The parent layout already validated the patient; here we add what
    // Notas renders.
    context.queryClient.ensureQueryData(notesQueryOptions(params.patientId)),
  component: NotesPage,
});

function NotesPage() {
  const { patientId } = Route.useParams();
  return (
    <PatientShell patientId={patientId} active="notes">
      <NotesTab patientId={patientId} />
    </PatientShell>
  );
}
