import type { PortalProfile } from '@nutri/schemas';
import { Link } from '@tanstack/react-router';
import { CheckIcon, ChevronRightIcon } from 'lucide-react';
import { InitialsAvatar } from '@/components/ui/avatar';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';
import { ageOfProfile, fullName, isGuardian } from '../profiles';
import { ClinicBadge } from './clinic-badge';

/** «Tú» or «Representante de Sofía, 9 años». */
export function relationshipLine(
  profile: PortalProfile,
  today?: string,
): string {
  return isGuardian(profile)
    ? t.portal.account.guardianOf(
        profile.firstName,
        ageOfProfile(profile, today),
      )
    : t.portal.profiles.self;
}

/** «Nutrición Rojas · Lcda. Carmen Rojas». */
export function clinicLine(profile: PortalProfile): string {
  return t.portal.profiles.clinicAndInviter(
    profile.clinicName,
    profile.invitedByName ?? t.portal.profile.unknownInviter,
  );
}

/**
 * One profile as a link card: who, how the account relates to them, and
 * the clinic with whoever invited. `to` is the screen it opens:
 * «Inicio» from the chooser, the current screen from the switcher.
 */
export function ProfileOption({
  profile,
  to,
  active = false,
  size = 'md',
  today,
  onSelect,
}: {
  profile: PortalProfile;
  to: '/portal/inicio' | '.';
  /** The profile on screen: highlighted, with a check. */
  active?: boolean;
  /** `lg` on the chooser screen. */
  size?: 'md' | 'lg';
  today?: string;
  onSelect?: () => void;
}) {
  return (
    <Link
      to={to}
      search={{ patient: profile.patientId }}
      onClick={onSelect}
      // The router marks the profile on screen `aria-current="page"`.
      className={cn(
        'flex min-h-touch items-center gap-3.5 rounded-card-sm border bg-surface text-foreground no-underline',
        'hover:border-primary focus-visible:border-primary',
        size === 'lg' ? 'p-4' : 'px-3.5 py-3',
        active && 'border-primary bg-primary-soft',
      )}
    >
      <InitialsAvatar
        firstName={profile.firstName}
        lastName={profile.lastName}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className={cn('font-bold', size === 'lg' && 'text-lg')}>
          {fullName(profile)}
        </span>
        <span className="text-sm">{relationshipLine(profile, today)}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
          <ClinicBadge
            clinicName={profile.clinicName}
            className="size-[22px] text-[11px]"
          />
          <span className="min-w-0 break-words">{clinicLine(profile)}</span>
        </span>
      </span>
      {active ? (
        <CheckIcon
          aria-label={t.portal.profiles.current}
          className="size-5 shrink-0 text-primary"
        />
      ) : (
        <ChevronRightIcon
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground"
        />
      )}
    </Link>
  );
}
