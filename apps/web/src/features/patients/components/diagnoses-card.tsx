import { Badge } from '@/components/ui/badge';
import { t } from '@/i18n';

/**
 * Diagnosis chips of the summary (spec §9.2). The data arrives with the
 * nutrition history (#87): until then the list is empty and nothing
 * renders — no placeholder, no errors.
 */
export function DiagnosisChips({
  diagnoses,
}: {
  diagnoses: readonly string[];
}) {
  if (diagnoses.length === 0) {
    return null;
  }
  return (
    <section aria-label={t.patients.summary.diagnoses}>
      <h2 className="m-0 mb-2 text-lg font-semibold">
        {t.patients.summary.diagnoses}
      </h2>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {diagnoses.map((diagnosis) => (
          <li key={diagnosis}>
            <Badge tone="neutral">{diagnosis}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
