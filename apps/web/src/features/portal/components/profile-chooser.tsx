import type { PortalProfile } from '@nutri/schemas';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { ProfileOption } from './profile-option';

/**
 * «¿A quién quieres ver?»: the first screen of an account with several
 * profiles and no remembered one on this device, or after a link to a
 * profile it no longer has. Each card opens that profile's «Inicio».
 */
export function ProfileChooser({
  profiles,
  email,
  onSignOut,
  signingOut = false,
  today,
}: {
  profiles: readonly PortalProfile[];
  email: string;
  onSignOut: () => void;
  signingOut?: boolean;
  today?: string;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 font-heading text-display font-medium lg:text-[40px] lg:leading-[1.1]">
          {t.portal.profiles.chooserTitle}
        </h1>
        <p className="m-0">{t.portal.profiles.chooserIntro(profiles.length)}</p>
      </header>

      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {profiles.map((profile) => (
          <li key={profile.patientId}>
            <ProfileOption
              profile={profile}
              to="/portal/inicio"
              size="lg"
              today={today}
            />
          </li>
        ))}
      </ul>

      <p className="m-0 text-center text-sm lg:text-left">
        {t.portal.profiles.missing}
      </p>

      <footer className="mt-auto flex flex-wrap items-center justify-center gap-x-1 border-t pt-5 text-sm text-muted-foreground lg:mt-0 lg:justify-start">
        <span className="break-all">{t.portal.profiles.signedInAs(email)}</span>
        <span aria-hidden>·</span>
        <Button
          variant="text"
          onClick={onSignOut}
          disabled={signingOut}
          className="text-sm"
        >
          {t.account.signOut}
        </Button>
      </footer>
    </div>
  );
}
