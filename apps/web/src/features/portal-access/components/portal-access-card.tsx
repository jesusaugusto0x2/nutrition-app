import type { AuthMe, PortalInvitationWithLink } from '@nutri/schemas';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/notice';
import { t } from '@/i18n';
import { authConfigQueryOptions, meQueryOptions } from '@/features/auth/api';
import { patientQueryOptions } from '@/features/patients/api';
import {
  apiErrorCode,
  portalAccessQueryOptions,
  portalInvitationQueryOptions,
  useCancelPortalInvitation,
  useCreatePortalInvitation,
  useResendPortalInvitation,
  useRevokePortalAccess,
} from '../api';
import type { InviteFormError } from './invite-form';
import { PortalAccessPanel } from './portal-access-panel';

/**
 * Whether the signed-in member may invite and revoke (D9: owners and
 * nutritionists). The API scopes staff routes to the first membership, the
 * same order `/api/auth/me` lists them in. The API refuses anyway.
 */
export function canManagePortalAccess(me: AuthMe | null | undefined): boolean {
  const role = me?.memberships[0]?.role;
  return role === 'owner' || role === 'nutritionist';
}

/**
 * The portal access card of the profile summary (#92), wired to the API.
 * The invitation link lives only in this component's state, right after
 * create or resend; it is never cached nor fetched again (D1).
 */
export function PortalAccessCard({ patientId }: { patientId: string }) {
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId));
  const { data: me } = useQuery(meQueryOptions());
  const { data: config } = useQuery(authConfigQueryOptions());
  const grants = useQuery(portalAccessQueryOptions(patientId));
  const pending = useQuery(portalInvitationQueryOptions(patientId));

  const create = useCreatePortalInvitation(patientId);
  const resend = useResendPortalInvitation(patientId);
  const cancel = useCancelPortalInvitation(patientId);
  const revoke = useRevokePortalAccess(patientId);

  const [inviting, setInviting] = useState(false);
  const [issued, setIssued] = useState<PortalInvitationWithLink | null>(null);

  if (grants.isError || pending.isError) {
    return (
      <FormAlert
        title={t.portalAccess.loadFailed}
        action={
          <Button
            type="button"
            variant="text"
            onClick={() => {
              void grants.refetch();
              void pending.refetch();
            }}
          >
            {t.common.retry}
          </Button>
        }
      >
        {t.portalAccess.tryAgain}
      </FormAlert>
    );
  }
  if (!grants.data || !pending.data) {
    return null;
  }

  const resetErrors = () => {
    create.reset();
    resend.reset();
    cancel.reset();
    revoke.reset();
  };

  return (
    <PortalAccessPanel
      patientFirstName={patient.firstName}
      patientSex={patient.sex}
      accesses={grants.data}
      invitation={pending.data.invitation}
      canManage={canManagePortalAccess(me)}
      emailEnabled={config?.emailAuthEnabled ?? true}
      issued={issued}
      onDismissIssued={() => setIssued(null)}
      inviting={inviting}
      onStartInvite={() => {
        resetErrors();
        setInviting(true);
      }}
      onCancelInvite={() => {
        create.reset();
        setInviting(false);
      }}
      onInvite={(values) => {
        create.mutate(values, {
          onSuccess: (result) => {
            setInviting(false);
            setIssued(result);
          },
        });
      }}
      inviteBusy={create.isPending}
      inviteError={create.isError ? inviteErrorOf(create.error) : null}
      onResend={(invitationId) => {
        resetErrors();
        resend.mutate(invitationId, { onSuccess: setIssued });
      }}
      onCancelInvitation={(invitationId) => {
        resetErrors();
        return cancel.mutateAsync(invitationId).catch(() => undefined);
      }}
      onRevoke={(accessId) => {
        resetErrors();
        return revoke.mutateAsync(accessId).catch(() => undefined);
      }}
      actionBusy={resend.isPending || cancel.isPending || revoke.isPending}
      actionFailed={resend.isError || cancel.isError || revoke.isError}
    />
  );
}

function inviteErrorOf(error: unknown): InviteFormError {
  switch (apiErrorCode(error)) {
    case 'ALREADY_HAS_ACCESS':
      return 'already-has-access';
    case 'INVITATION_PENDING':
      return 'pending';
    default:
      return 'failed';
  }
}
