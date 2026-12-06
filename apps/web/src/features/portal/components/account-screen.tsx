import { type AuthMe, type PortalProfile, todayIsoDate } from '@nutri/schemas';
import { LogOutIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { t } from '@/i18n';
import { ageOfProfile, fullName, isGuardian } from '../profiles';

export interface AccountScreenProps {
  user: Pick<AuthMe['user'], 'name' | 'email'>;
  signInMethods: AuthMe['signInMethods'];
  profiles: readonly PortalProfile[];
  /** The profile on screen, marked «Viendo ahora». */
  activeId: string;
  onSignOut: () => void;
  signingOut?: boolean;
  /** The API did not confirm the sign-out: the session is still open. */
  signOutFailed?: boolean;
  today?: string;
}

/**
 * Portal «Mi cuenta»: the account's data (read-only: the clinic corrects
 * it), how it signs in, its profiles, who invited it to each, and
 * sign-out. No phone and no password change (D6).
 */
export function AccountScreen({
  user,
  signInMethods,
  profiles,
  activeId,
  onSignOut,
  signingOut = false,
  signOutFailed = false,
  today = todayIsoDate(),
}: AccountScreenProps) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
        {t.portal.account.title}
      </h1>

      <Section title={t.portal.account.yourData}>
        <dl className="m-0 grid gap-3 sm:grid-cols-2">
          <Datum label={t.portal.account.name} value={user.name} />
          <Datum label={t.portal.account.email} value={user.email} />
        </dl>
        <p className="m-0 text-meta text-muted-foreground">
          {t.portal.account.correctHint}
        </p>
      </Section>

      <Section title={t.portal.account.signIn}>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {signInMethods.includes('google') && (
            <MethodRow
              title={t.portal.account.google}
              hint={t.portal.account.googleHint(user.email)}
            />
          )}
          {signInMethods.includes('password') && (
            <MethodRow
              title={t.portal.account.password}
              hint={t.portal.account.passwordHint}
            />
          )}
        </ul>
      </Section>

      <Section
        title={t.portal.account.profiles}
        hint={t.portal.account.profilesHint}
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {profiles.map((profile) => (
            <li
              key={profile.patientId}
              className="flex items-center gap-3 border-b border-divider py-3 last:border-b-0"
            >
              <InitialsAvatar
                firstName={profile.firstName}
                lastName={profile.lastName}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{fullName(profile)}</span>
                <span className="text-sm text-muted-foreground">
                  {isGuardian(profile)
                    ? t.portal.account.guardianOf(
                        profile.firstName,
                        ageOfProfile(profile, today),
                      )
                    : t.portal.account.self}
                  {' · '}
                  {profile.clinicName}
                </span>
              </div>
              {profile.patientId === activeId && (
                <Badge size="sm">{t.portal.account.viewingNow}</Badge>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title={t.portal.account.nutritionist}
        hint={t.portal.account.nutritionistHint}
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {profiles.map((profile) => (
            <li
              key={profile.patientId}
              className="flex flex-col border-b border-divider py-3 last:border-b-0"
            >
              <span className="font-bold">
                {profile.invitedByName ?? t.portal.profile.unknownInviter}
              </span>
              <span className="text-sm text-muted-foreground">
                {profile.clinicName}
              </span>
              <span className="text-sm text-muted-foreground">
                {t.portal.account.invitedToSee(
                  isGuardian(profile)
                    ? profile.firstName
                    : t.portal.account.selfWho(profile.firstName),
                )}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <div className="flex flex-col gap-2">
        <Button
          variant="secondary"
          onClick={onSignOut}
          disabled={signingOut}
          className="self-start"
        >
          <LogOutIcon aria-hidden />
          {t.account.signOut}
        </Button>
        {signOutFailed && (
          <p role="alert" className="m-0 text-sm font-bold text-error">
            {t.account.signOutFailed}
          </p>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-col items-start">
        <CardTitle>{title}</CardTitle>
        {hint && <p className="m-0 text-meta text-muted-foreground">{hint}</p>}
      </CardHeader>
      {children}
    </Card>
  );
}

function Datum({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="m-0 font-bold break-words">{value}</dd>
    </div>
  );
}

function MethodRow({ title, hint }: { title: string; hint: string }) {
  return (
    <li className="flex flex-col">
      <span className="font-bold">{title}</span>
      <span className="text-meta text-muted-foreground">{hint}</span>
    </li>
  );
}
