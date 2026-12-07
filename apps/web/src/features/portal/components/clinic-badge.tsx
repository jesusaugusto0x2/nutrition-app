import { initialsOf } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/** «NR» for «Nutrición Rojas»: first letters of the first two words. */
export function clinicInitials(clinicName: string): string {
  const [first = '', second = ''] = clinicName.trim().split(/\s+/);
  return initialsOf(first, second);
}

/** The clinic as a rounded square with its initials. Decorative. */
export function ClinicBadge({
  clinicName,
  className,
}: {
  clinicName: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-nav bg-primary font-bold text-primary-foreground select-none',
        className,
      )}
    >
      {clinicInitials(clinicName)}
    </span>
  );
}
