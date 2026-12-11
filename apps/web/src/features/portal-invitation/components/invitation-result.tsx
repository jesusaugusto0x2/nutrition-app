import type {
  PortalInvitationClosedState,
  PortalInvitationPreview,
} from '@nutri/schemas';
import { Link } from '@tanstack/react-router';
import { CheckIcon, ClockIcon, LinkIcon, UserCheckIcon } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { ClinicBadge } from '@/features/portal/components/clinic-badge';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';
import { invitationHeadingClass, personInitials } from './invitation-intro';

/** A round icon, a focused title and its explanation. */
function ResultHeader({
  icon,
  tone,
  title,
  focusHeading,
  children,
}: {
  icon: ReactNode;
  tone: 'primary' | 'amber';
  title: string;
  focusHeading: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  // It replaces a form or a loading line that may have had focus.
  useEffect(() => {
    if (focusHeading) {
      heading.current?.focus();
    }
  }, [focusHeading]);

  return (
    <>
      <span
        className={cn(
          'flex size-20 items-center justify-center rounded-full [&_svg]:size-10',
          tone === 'primary'
            ? 'bg-primary-soft text-primary'
            : 'bg-amber-soft text-amber',
        )}
      >
        {icon}
      </span>
      <header className="flex flex-col gap-2.5">
        <h1 ref={heading} tabIndex={-1} className={invitationHeadingClass}>
          {title}
        </h1>
        {children}
      </header>
    </>
  );
}

/** «Agregamos un perfil nuevo», after accepting while signed in. */
export function InvitationProfileAdded({
  invitation,
  patientId,
  focusHeading = true,
}: {
  invitation: PortalInvitationPreview;
  patientId: string;
  /** Off in the catalog, which shows several at once. */
  focusHeading?: boolean;
}) {
  const self = invitation.inviteeType === 'self';

  return (
    <div className="flex flex-1 flex-col gap-6">
      <ResultHeader
        icon={<CheckIcon aria-hidden strokeWidth={1.8} />}
        tone="primary"
        title={t.invitation.added.title}
        focusHeading={focusHeading}
      >
        <p className="m-0">
          {self
            ? t.invitation.added.bodySelf(invitation.clinicName)
            : t.invitation.added.bodyGuardian(
                invitation.patientFirstName,
                invitation.clinicName,
              )}
        </p>
      </ResultHeader>

      <div className="flex items-center gap-3 rounded-card border bg-surface p-4">
        <span
          aria-hidden
          className="flex size-[46px] shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary select-none"
        >
          {personInitials(invitation.patientFirstName)}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <strong>{invitation.patientFirstName}</strong>
          <span className="text-meta">
            {self ? t.invitation.added.you : t.invitation.added.guardian}
          </span>
          <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
            <ClinicBadge
              clinicName={invitation.clinicName}
              className="size-5 text-[9px]"
            />
            {invitation.clinicName} · {invitation.inviterName}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Link
          to="/portal/inicio"
          search={{ patient: patientId }}
          className={buttonVariants({ size: 'lg', fullWidth: true })}
        >
          {self
            ? t.invitation.added.viewSelf(invitation.clinicName)
            : t.invitation.added.viewGuardian(invitation.patientFirstName)}
        </Link>
        <Link
          to="/portal/elegir"
          className={buttonVariants({
            variant: 'secondary',
            size: 'md',
            fullWidth: true,
          })}
        >
          {t.invitation.added.allProfiles}
        </Link>
      </div>
    </div>
  );
}

/**
 * A link that no longer works. Each state says what to do; none offers to
 * request a link alone, since only the clinic can send a new invitation.
 */
export function InvitationClosed({
  state,
  emailAuthEnabled,
  focusHeading = true,
}: {
  state: PortalInvitationClosedState;
  emailAuthEnabled: boolean;
  /** Off in the catalog, which shows several at once. */
  focusHeading?: boolean;
}) {
  const text = t.invitation.closed;

  if (state === 'used') {
    return (
      <div className="flex flex-1 flex-col gap-6">
        <ResultHeader
          icon={<UserCheckIcon aria-hidden strokeWidth={1.8} />}
          tone="primary"
          title={text.usedTitle}
          focusHeading={focusHeading}
        >
          <p className="m-0">{text.usedBody}</p>
        </ResultHeader>
        <Link
          to="/login"
          className={buttonVariants({ size: 'lg', fullWidth: true })}
        >
          {text.signIn}
        </Link>
        <p className="m-0 text-meta text-muted-foreground">{text.usedHint}</p>
      </div>
    );
  }

  const expired = state === 'expired';
  return (
    <div className="flex flex-1 flex-col gap-6">
      <ResultHeader
        icon={
          expired ? (
            <ClockIcon aria-hidden strokeWidth={1.8} />
          ) : (
            <LinkIcon aria-hidden strokeWidth={1.8} />
          )
        }
        tone="amber"
        title={expired ? text.expiredTitle : text.invalidTitle}
        focusHeading={focusHeading}
      >
        <p className="m-0">
          {expired
            ? emailAuthEnabled
              ? text.expiredBody
              : text.expiredBodyNoEmail
            : text.invalidBody}
        </p>
        {!expired && (
          <p className="m-0 text-muted-foreground">
            {emailAuthEnabled ? text.invalidHint : text.invalidHintNoEmail}
          </p>
        )}
      </ResultHeader>

      <footer className="mt-auto border-t pt-5 text-center lg:mt-0 lg:text-left">
        {t.invitation.haveAccount}{' '}
        <Link to="/login" className="font-bold">
          {t.invitation.signIn}
        </Link>
      </footer>
    </div>
  );
}
