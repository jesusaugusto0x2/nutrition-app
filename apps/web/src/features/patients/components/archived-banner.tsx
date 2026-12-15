import type { Patient } from '@nutri/schemas';
import { ArchiveIcon, RotateCcwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';

/**
 * Top of an archived patient's profile: since when, what it means and, for
 * owners and nutritionists, the way back. Assistants read who can restore.
 */
export function ArchivedBanner({
  archivedAt,
  sex,
  canRestore,
  onRestore,
}: {
  archivedAt: string;
  sex: Patient['sex'];
  canRestore: boolean;
  onRestore: () => void;
}) {
  const { archived, restore } = t.patients;
  return (
    <section
      aria-label={archived.banner}
      className="flex flex-col gap-3.5 rounded-card-sm border border-amber-border bg-amber-soft px-4.5 py-4 text-amber md:flex-row md:items-center"
    >
      <div className="flex flex-1 items-start gap-3">
        <ArchiveIcon aria-hidden className="mt-0.5 size-6 flex-none" />
        <div>
          <p className="m-0 text-lg font-bold">{archived.banner}</p>
          <p className="m-0">
            {archived.bannerDescription(formatDate(archivedAt))}
          </p>
          {!canRestore && (
            <p className="m-0 mt-1 text-meta">{archived.bannerReadOnly(sex)}</p>
          )}
        </div>
      </div>
      {canRestore && (
        <Button onClick={onRestore} className="w-full md:w-auto">
          <RotateCcwIcon aria-hidden className="size-5" />
          {restore.action}
        </Button>
      )}
    </section>
  );
}
