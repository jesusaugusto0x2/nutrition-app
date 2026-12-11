import {
  normalizeEmail,
  type PortalInvitationClosedState,
  type PortalInvitationPreview,
} from '@nutri/schemas';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/notice';
import { authConfigQueryOptions, meQueryOptions } from '@/features/auth/api';
import { AuthLayout } from '@/features/auth/components/auth-layout';
import { CheckEmail } from '@/features/auth/components/check-email';
import { t } from '@/i18n';
import {
  closedStateOf,
  invitationLookupQueryOptions,
  isEmailMismatch,
  useAcceptSignedIn,
  useAcceptWithPassword,
  useSignOutHere,
} from '../api';
import { InvitationClosed, InvitationProfileAdded } from './invitation-result';
import {
  InvitationOtherAccount,
  InvitationSameAccount,
} from './invitation-signed-in';
import {
  type InvitationGoogleError,
  InvitationSignedOut,
} from './invitation-signed-out';

/** What happened on this page, ahead of what the lookup says. */
type Outcome =
  | { kind: 'sent'; email: string }
  | { kind: 'added'; invitation: PortalInvitationPreview; patientId: string }
  | { kind: 'closed'; state: PortalInvitationClosedState };

/**
 * `/invitacion/$token` (#93): reads the link's state and who is signed in,
 * then shows one of: the signed-out form, accept with this account, the
 * account is another email, or a closed link.
 */
export function InvitationPage({
  token,
  googleError,
}: {
  token: string;
  googleError?: InvitationGoogleError;
}) {
  const lookup = useQuery(invitationLookupQueryOptions(token));
  const me = useQuery(meQueryOptions());
  const { data: authConfig } = useQuery(authConfigQueryOptions());
  // As on sign-up: until the config arrives, assume email auth is on.
  const emailAuthEnabled = authConfig?.emailAuthEnabled ?? true;
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const acceptWithPassword = useAcceptWithPassword(token);
  const acceptSignedIn = useAcceptSignedIn(token);
  const signOut = useSignOutHere();

  const preview = lookup.data?.invitation ?? null;
  const panel =
    preview?.inviteeType === 'guardian'
      ? {
          title: t.invitation.panelTitleGuardian,
          subtitle: t.invitation.panelSubtitleGuardian,
        }
      : {
          title: t.invitation.panelTitleSelf,
          subtitle: t.invitation.panelSubtitleSelf,
        };

  const content = (() => {
    if (outcome?.kind === 'sent') {
      return <CheckEmail email={outcome.email} />;
    }
    if (outcome?.kind === 'added') {
      return (
        <InvitationProfileAdded
          invitation={outcome.invitation}
          patientId={outcome.patientId}
        />
      );
    }
    if (outcome?.kind === 'closed') {
      return (
        <InvitationClosed
          state={outcome.state}
          emailAuthEnabled={emailAuthEnabled}
        />
      );
    }

    if (lookup.isError || me.isError) {
      return (
        <div className="flex flex-col gap-4">
          <FormAlert title={t.common.errorTitle}>
            {t.invitation.loadFailed}
          </FormAlert>
          <Button
            variant="secondary"
            onClick={() => {
              void lookup.refetch();
              void me.refetch();
            }}
          >
            {t.invitation.retry}
          </Button>
        </div>
      );
    }
    if (!lookup.data || me.data === undefined) {
      return (
        <p role="status" className="m-0 text-muted-foreground">
          {t.invitation.loading}
        </p>
      );
    }

    const { state } = lookup.data;
    if (state !== 'pending' || !preview) {
      return (
        <InvitationClosed
          state={state === 'pending' ? 'invalid' : state}
          emailAuthEnabled={emailAuthEnabled}
        />
      );
    }

    const account = me.data;
    if (!account) {
      return (
        <InvitationSignedOut
          token={token}
          invitation={preview}
          googleError={googleError}
          emailAuthEnabled={emailAuthEnabled}
          onAccept={(values) => acceptWithPassword.mutateAsync(values)}
          onSent={() =>
            setOutcome({ kind: 'sent', email: preview.invitedEmail })
          }
          onClosed={(closed) => setOutcome({ kind: 'closed', state: closed })}
        />
      );
    }

    const sameEmail =
      normalizeEmail(account.user.email) ===
      normalizeEmail(preview.invitedEmail);
    if (!sameEmail) {
      return (
        <InvitationOtherAccount
          invitation={preview}
          currentEmail={account.user.email}
          onSignOut={() => signOut.mutateAsync()}
        />
      );
    }

    return (
      <InvitationSameAccount
        invitation={preview}
        userName={account.user.name}
        accepting={acceptSignedIn.isPending}
        failed={
          acceptSignedIn.isError &&
          !closedStateOf(acceptSignedIn.error) &&
          !isEmailMismatch(acceptSignedIn.error)
        }
        signingOut={signOut.isPending}
        onSignOut={() => signOut.mutate()}
        onAccept={() =>
          acceptSignedIn.mutate(undefined, {
            onSuccess: ({ patientId }) =>
              setOutcome({ kind: 'added', invitation: preview, patientId }),
            onError: (error) => {
              const closed = closedStateOf(error);
              if (closed) {
                setOutcome({ kind: 'closed', state: closed });
              } else if (isEmailMismatch(error)) {
                // The session changed elsewhere: read who is signed in.
                void me.refetch();
              }
            },
          })
        }
      />
    );
  })();

  return (
    <AuthLayout panelTitle={panel.title} panelSubtitle={panel.subtitle}>
      {content}
    </AuthLayout>
  );
}
