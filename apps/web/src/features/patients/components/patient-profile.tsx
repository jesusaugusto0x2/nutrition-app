import { ConsultationList } from '@/features/consultations/components/consultation-list';
import { PatientShell } from './patient-shell';
import { SummaryTab } from './summary-tab';

/**
 * Resumen tab (default): the §9.2 snapshot on top, and the consultation
 * list below — it stays as the entry point to edit past consultations
 * until Control de medidas (#83) offers the same per-record edit links.
 */
export function PatientProfile({ patientId }: { patientId: string }) {
  return (
    <PatientShell patientId={patientId} active="summary">
      <div className="space-y-6">
        <SummaryTab patientId={patientId} />
        <ConsultationList patientId={patientId} />
      </div>
    </PatientShell>
  );
}
