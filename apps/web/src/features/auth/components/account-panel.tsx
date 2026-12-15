import { Link, type LinkProps } from '@tanstack/react-router';
import {
  Building2Icon,
  LogOutIcon,
  type LucideIcon,
  SmartphoneIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';

export interface AccountPanelProps {
  name: string;
  email: string;
  onSignOut: () => void;
  /** The request is in flight: the button stays disabled. */
  signingOut?: boolean;
  /** The API did not confirm, so the session is still open. */
  failed?: boolean;
  /**
   * «Mi portal»: staff who are also a patient (or a guardian) somewhere
   * reach their own portal from the clinic app.
   */
  portalLink?: boolean;
  /** «Consultorio»: the settings of the clinic the user works in. */
  clinicName?: string;
  /** After following a link, e.g. to close the menu the panel is in. */
  onNavigate?: () => void;
  className?: string;
}

/** A destination of the account, with a line saying what is there. */
function AccountLink({
  to,
  icon: Icon,
  label,
  hint,
  onNavigate,
}: {
  to: LinkProps['to'];
  icon: LucideIcon;
  label: string;
  hint: string;
  onNavigate?: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onNavigate}
      className="group -mx-2 flex min-h-touch items-center gap-2.5 rounded-nav px-2 py-1 text-foreground no-underline hover:text-primary aria-[current=page]:bg-primary-soft"
    >
      <Icon
        aria-hidden
        className="size-5 flex-none text-muted-foreground group-aria-[current=page]:text-primary"
      />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-meta font-bold">{label}</span>
        <span className="text-sm break-words text-muted-foreground">
          {hint}
        </span>
      </span>
    </Link>
  );
}

/**
 * Who is signed in, with «Cerrar sesión». Same block as the portal sidebar
 * footer in the prototype; the staff app had no design for it yet.
 */
export function AccountPanel({
  name,
  email,
  onSignOut,
  signingOut = false,
  failed = false,
  portalLink = false,
  clinicName,
  onNavigate,
  className,
}: AccountPanelProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-meta font-bold break-words">{name}</span>
      <span className="text-sm break-all text-muted-foreground">{email}</span>
      {clinicName && (
        <AccountLink
          to="/consultorio"
          icon={Building2Icon}
          label={t.account.clinic}
          hint={t.account.clinicHint(clinicName)}
          onNavigate={onNavigate}
        />
      )}
      {portalLink && (
        <AccountLink
          to="/portal"
          icon={SmartphoneIcon}
          label={t.portal.myPortal.label}
          hint={t.portal.myPortal.hint}
          onNavigate={onNavigate}
        />
      )}
      <Button
        variant="text"
        onClick={onSignOut}
        disabled={signingOut}
        className="mt-1 -ml-1 self-start text-meta [&_svg:not([class*='size-'])]:size-5"
      >
        <LogOutIcon aria-hidden />
        {t.account.signOut}
      </Button>
      {failed && (
        <p role="alert" className="m-0 text-sm font-bold text-error">
          {t.account.signOutFailed}
        </p>
      )}
    </div>
  );
}
