import type { NutritionHistory } from '@nutri/schemas';
import { t } from '@/i18n';

/**
 * «Diagnósticos» of the summary (§9.2): the clinical and nutritional
 * diagnoses written in the nutrition history (#88), each on its own row.
 * They are free text, shown as written (the design's chips would need the
 * text split, which free text cannot do reliably). Renders nothing until
 * the history has a diagnosis.
 */
export function DiagnosesCard({
  history,
}: {
  history: Pick<
    NutritionHistory,
    'clinicalDiagnosis' | 'nutritionalDiagnosis'
  > | null;
}) {
  const rows = [
    [t.patients.summary.clinicalDiagnosis, history?.clinicalDiagnosis],
    [t.patients.summary.nutritionalDiagnosis, history?.nutritionalDiagnosis],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  if (rows.length === 0) {
    return null;
  }
  return (
    <section
      aria-labelledby="summary-diagnoses"
      className="flex flex-col gap-3 rounded-card border bg-surface px-6 py-5.5"
    >
      <h2 id="summary-diagnoses" className="m-0 text-section font-bold">
        {t.patients.summary.diagnoses}
      </h2>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
        {rows.map(([label, text]) => (
          <div key={label} className="contents">
            <dt className="text-meta text-muted-foreground">{label}</dt>
            <dd className="m-0 whitespace-pre-line">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
