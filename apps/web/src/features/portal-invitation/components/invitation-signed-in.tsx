import type { PortalInvitationPreview } from '@nutri/schemas';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/notice';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { InvitationIntro } from './invitation-intro';

/**
 * Signed in with the invited email (D3): one button adds the profile to this
 * account. Staff accounts too (a nutritionist who is a patient elsewhere).
 */
export function InvitationSameAccount({
  invitation,
  userName,
  accepting,
  failed,
  onAccept,
  onSignOut,
  signingOut,
}: {
  invitation: PortalInvitationPreview;
  userName: string;
  accepting: boolean;
  failed: boolean;
  onAccept: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <InvitationIntro invitation={invitation} />

      <div className="flex flex-col gap-1 rounded-card bg-primary-soft px-[18px] py-4">
        <strong className="break-all">
          {t.invitation.sameAccount.title(invitation.invitedEmail)}
        </strong>
        <p className="m-0 text-meta">{t.invitation.sameAccount.body}</p>
      </div>

      {failed && (
        <FormAlert title={t.common.errorTitle}>
          {t.invitation.sameAccount.acceptFailed}
        </FormAlert>
      )}

      <Button size="lg" fullWidth disabled={accepting} onClick={onAccept}>
        {t.invitation.sameAccount.accept}
      </Button>

      <p className="m-0 text-center text-meta text-muted-foreground">
        {t.invitation.expires(formatDate(invitation.expiresAt))}
      </p>

      <footer className="mt-auto flex flex-wrap items-center justify-center gap-x-1 border-t pt-5 lg:mt-0">
        {t.invitation.sameAccount.notYou(userName)}
        <Button variant="text" disabled={signingOut} onClick={onSignOut}>
          {t.invitation.sameAccount.signOut}
        </Button>
      </footer>
    </div>
  );
}

/**
 * Signed in with another email: nothing is accepted. Signing out keeps the
 * visitor here, on the signed-out form, to continue with the invited email.
 */
export function InvitationOtherAccount({
  invitation,
  currentEmail,
  onSignOut,
}: {
  invitation: PortalInvitationPreview;
  currentEmail: string;
  /** Resolves once signed out; rejects when the API refused. */
  onSignOut: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const signOut = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onSignOut();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      <InvitationIntro invitation={invitation} />

      <FormAlert
        title={t.invitation.otherAccount.title(invitation.invitedEmail)}
      >
        {t.invitation.otherAccount.body(currentEmail)}
      </FormAlert>

      {failed && (
        <FormAlert title={t.common.errorTitle}>
          {t.invitation.otherAccount.signOutFailed}
        </FormAlert>
      )}

      <Button
        size="lg"
        fullWidth
        disabled={busy}
        onClick={() => void signOut()}
      >
        {t.invitation.otherAccount.signOut}
      </Button>

      <p className="m-0 text-center text-meta text-muted-foreground">
        {t.invitation.otherAccount.notForYou}
      </p>
    </div>
  );
}
