import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AcceptPortalInvitationWithPassword,
  acceptPortalInvitationWithPasswordSchema,
  type PortalInvitationPreview,
  SIGN_UP_NAME_MAX_LENGTH,
} from '@nutri/schemas';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/components/ui/notice';
import { OrSeparator } from '@/components/ui/or-separator';
import { PasswordInput } from '@/components/ui/password-input';
import { GoogleButton } from '@/features/auth/components/google-button';
import {
  PasswordHint,
  passwordError,
} from '@/features/auth/components/password-hint';
import {
  type RequestFailure,
  RequestFailureAlert,
  readRequestFailure,
} from '@/features/auth/components/request-failure';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { closedStateOf, googleInvitationHref } from '../api';
import { InvitationIntro } from './invitation-intro';

/** `?error=` the API puts on this page after a Google attempt. */
export type InvitationGoogleError = 'google-email' | 'google';

/**
 * The invitee is signed out: continue with Google (the email must be the
 * invited one) or, where email auth is on, create a password. Nothing here
 * says whether the invited email already has an account.
 */
export function InvitationSignedOut({
  token,
  invitation,
  googleError,
  emailAuthEnabled,
  onAccept,
  onSent,
  onClosed,
}: {
  token: string;
  invitation: PortalInvitationPreview;
  googleError?: InvitationGoogleError;
  emailAuthEnabled: boolean;
  /** Sends the password form; resolves when the API accepted it (202). */
  onAccept: (values: AcceptPortalInvitationWithPassword) => Promise<void>;
  /** The check-your-email screen. */
  onSent: () => void;
  /** The link closed meanwhile (expired, used, replaced). */
  onClosed: (state: 'expired' | 'used' | 'invalid') => void;
}) {
  const [failure, setFailure] = useState<RequestFailure | null>(null);
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(acceptPortalInvitationWithPasswordSchema),
    defaultValues: { name: '', password: '' },
  });

  const onSubmit = async (values: AcceptPortalInvitationWithPassword) => {
    setFailure(null);
    try {
      await onAccept(values);
      onSent();
    } catch (error) {
      const closed = closedStateOf(error);
      if (closed) {
        onClosed(closed);
        return;
      }
      setFailure(readRequestFailure(error));
    }
  };

  // Only a sign-in in this browser can return here with `?error=`; a stale
  // one stays until the next attempt, which is fine.
  const googleAlert =
    googleError === 'google-email' ? (
      <FormAlert title={t.invitation.googleEmailTitle}>
        {t.invitation.googleEmail(invitation.invitedEmail)}
      </FormAlert>
    ) : googleError === 'google' ? (
      <FormAlert title={t.invitation.googleFailedTitle}>
        {emailAuthEnabled
          ? t.invitation.googleFailedBody
          : t.invitation.googleFailedBodyGoogleOnly}
      </FormAlert>
    ) : null;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <InvitationIntro invitation={invitation} benefits />

      <div className="flex flex-col gap-2">
        <span className="font-bold">{t.invitation.yourEmail}</span>
        <p className="m-0 flex min-h-touch items-center rounded-field bg-background px-4 font-bold break-all">
          {invitation.invitedEmail}
        </p>
        <p className="m-0 text-meta text-muted-foreground">
          {t.invitation.emailHelp}
        </p>
      </div>

      {googleAlert}

      <div className="flex flex-col gap-2">
        <GoogleButton href={googleInvitationHref(token)} />
        <p className="m-0 text-center text-sm text-muted-foreground">
          {emailAuthEnabled ? t.invitation.googleHint : t.invitation.googleOnly}
        </p>
      </div>

      {emailAuthEnabled && (
        <>
          <OrSeparator>{t.invitation.orPassword}</OrSeparator>

          {failure && (
            <RequestFailureAlert
              failure={failure}
              unknownBody={t.invitation.createFailed}
            />
          )}

          <form
            noValidate
            onSubmit={(event) => void handleSubmit(onSubmit)(event)}
            className="flex flex-col gap-[18px]"
          >
            <Controller
              name="name"
              control={control}
              render={({ field, fieldState }) => (
                <FormField
                  label={t.signUp.name}
                  error={
                    fieldState.error &&
                    (field.value.trim()
                      ? t.signUp.tooLong(SIGN_UP_NAME_MAX_LENGTH)
                      : t.signUp.nameRequired)
                  }
                >
                  {(controlProps) => (
                    <Input
                      {...controlProps}
                      {...field}
                      size="lg"
                      autoComplete="name"
                      placeholder={t.signUp.namePlaceholder}
                    />
                  )}
                </FormField>
              )}
            />

            <Controller
              name="password"
              control={control}
              render={({ field, fieldState }) => (
                <FormField
                  label={t.auth.password}
                  description={<PasswordHint password={field.value} />}
                  error={fieldState.error && passwordError(field.value)}
                >
                  {(controlProps) => (
                    <PasswordInput
                      {...controlProps}
                      {...field}
                      autoComplete="new-password"
                    />
                  )}
                </FormField>
              )}
            />

            <Button
              type="submit"
              size="lg"
              fullWidth
              disabled={formState.isSubmitting}
            >
              {t.invitation.submit}
            </Button>
          </form>
        </>
      )}

      <p className="m-0 text-center text-meta text-muted-foreground">
        {t.invitation.expires(formatDate(invitation.expiresAt))}
      </p>

      <footer className="mt-auto border-t pt-5 text-center lg:mt-0">
        {t.invitation.haveAccount}{' '}
        <Link
          to="/login"
          search={{ redirect: `/invitacion/${encodeURIComponent(token)}` }}
          className="font-bold"
        >
          {t.invitation.signIn}
        </Link>
      </footer>
    </div>
  );
}
