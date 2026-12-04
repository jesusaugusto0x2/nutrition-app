import type { Consultation } from '@nutri/schemas';
import {
  type LengthMeasureKey,
  type MeasureChange,
  summarizeMeasureChanges,
} from '@nutri/utils';
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { t } from '@/i18n';
import {
  changeDirection,
  type ChangeDirection,
  formatDate,
  formatQuantity,
  formatQuantityChange,
  formatQuantityWithUnit,
} from '@/lib/format';

const labels: Record<LengthMeasureKey, string> = {
  waistCm: t.consultations.waist,
  hipCm: t.consultations.hip,
  armCm: t.consultations.arm,
  legCm: t.consultations.leg,
};

const tones: Record<ChangeDirection, BadgeTone> = {
  down: 'primary',
  up: 'amber',
  none: 'neutral',
};

/**
 * «Medidas · cambio desde el …» card of the summary tab (#116): the total
 * change of waist, hip, arm and leg, each between the first and the latest
 * consultation that recorded it. Rows on phones, four soft cells from `md`
 * up. Renders nothing when no consultation recorded a measurement.
 */
export function MeasureChangesCard({
  consultations,
}: {
  consultations: readonly Consultation[];
}) {
  const summary = summarizeMeasureChanges(consultations);
  if (!summary) {
    return null;
  }

  return (
    <section
      aria-labelledby="summary-measures"
      className="flex flex-col gap-1 rounded-card border bg-surface px-6 py-5.5 md:gap-3.5"
    >
      <h2 id="summary-measures" className="m-0 text-section font-bold">
        {t.patients.summary.measures.title}{' '}
        <span className="text-meta font-normal text-muted-foreground">
          {t.patients.summary.measures.since(formatDate(summary.since))}
        </span>
      </h2>

      <ul className="m-0 flex list-none flex-col p-0 md:hidden">
        {summary.changes.map((change) => (
          <li
            key={change.key}
            className="flex items-center justify-between gap-3 border-t border-divider py-3"
          >
            <span className="flex flex-col">
              <span className="font-bold">{labels[change.key]}</span>
              <span className="text-meta text-muted-foreground">
                {detail(change, summary.since)}
              </span>
            </span>
            {change.change === null ? (
              <span className="text-right text-meta text-muted-foreground">
                {t.patients.summary.measures.needsAnother}
              </span>
            ) : (
              <ChangeBadge change={change.change} />
            )}
          </li>
        ))}
      </ul>

      <div className="hidden grid-cols-4 gap-3 md:grid">
        {summary.changes.map((change) => (
          <StatCard
            key={change.key}
            variant="mini"
            label={labels[change.key]}
            value={
              change.change === null
                ? '—'
                : formatQuantityChange(change.change, 'length')
            }
            context={detail(change, summary.since)}
          />
        ))}
      </div>
    </section>
  );
}

/** «de 92 a 85 cm», with «· desde el …» when it started later. */
function detail(change: MeasureChange, since: string): string {
  const { measures } = t.patients.summary;
  if (!change.last) {
    return measures.onlyOne(
      formatQuantityWithUnit(change.first.value, 'length'),
      formatDate(change.first.date),
    );
  }
  const from = formatQuantity(change.first.value, 'length');
  const to = formatQuantityWithUnit(change.last.value, 'length');
  return change.first.date === since
    ? measures.range(from, to)
    : measures.rangeSince(from, to, formatDate(change.first.date));
}

function ChangeBadge({ change }: { change: number }) {
  const direction = changeDirection(change, 'length');
  return (
    <Badge tone={tones[direction]} className="shrink-0">
      {direction === 'down' && <ArrowDownIcon aria-hidden className="size-4" />}
      {direction === 'up' && <ArrowUpIcon aria-hidden className="size-4" />}
      {direction === 'none'
        ? t.trend.none
        : formatQuantityChange(change, 'length')}
    </Badge>
  );
}
