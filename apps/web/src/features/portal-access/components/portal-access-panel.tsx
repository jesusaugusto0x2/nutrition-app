import type {
  CreatePortalInvitationInput,
  PatientSex,
  PortalAccess,
  PortalInvitation,
  PortalInvitationWithLink,
} from '@nutri/schemas';
import { BanIcon, MailIcon, RotateCwIcon, SmartphoneIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormAlert } from '@/components/ui/notice';
import { t } from '@/i18n';
import { formatDate, formatDateOrToday } from '@/lib/format';
import { InviteForm, type InviteFormError } from './invite-form';
import { IssuedLink } from './issued-link';

export interface PortalAccessPanelProps {
  patientFirstName: string;
  patientSex: PatientSex;
  accesses: PortalAccess[];
  invitation: PortalInvitation | null;
  /** Owners and nutritionists manage access; assistants only see it. */
  canManage: boolean;
  /**
   * Archived patient (#130): the portal hides them, so the card says access
   * is paused and offers no action (the API refuses invitations anyway).
   */
  archived?: boolean;
  /** Whether the API emails the link (`emailAuthEnabled`). */
  emailEnabled: boolean;
  /** The create/resend response, held only until «Listo». */
  issued: PortalInvitationWithLink | null;
  onDismissIssued: () => void;
  inviting: boolean;
  onStartInvite: () => void;
  onCancelInvite: () => void;
  onInvite: (values: CreatePortalInvitationInput) => void;
  inviteBusy?: boolean;
  inviteError?: InviteFormError | null;
  /** Initial form values (the catalog shows a filled-in form). */
  inviteDefaults?: Partial<CreatePortalInvitationInput>;
  onResend: (invitationId: string) => void;
  onCancelInvitation: (invitationId: string) => Promise<unknown>;
  onRevoke: (accessId: string) => Promise<unknown>;
  actionBusy?: boolean;
  actionFailed?: boolean;
}

/**
 * «Acceso al portal» in the profile summary (design `Acceso-portal-estados`):
 * who can see the patient in the portal, the pending invitation and the
 * controls to invite, resend, cancel and revoke. Presentational: data and
 * mutations come from `PortalAccessCard`, so the catalog can show every state.
 */
export function PortalAccessPanel(props: PortalAccessPanelProps) {
  const {
    accesses,
    invitation,
    archived = false,
    emailEnabled,
    actionFailed,
  } = props;
  const canManage = props.canManage && !archived;
  const issued = archived ? null : props.issued;
  const inviting = props.inviting && !archived;
  const { portalAccess: texts } = t;
  const [accessToRevoke, setAccessToRevoke] = useState<PortalAccess | null>(
    null,
  );
  const [cancelling, setCancelling] = useState(false);
  const titleId = useId();
  const blockedId = useId();

  const empty = accesses.length === 0 && !invitation;
  const badge: { label: string; tone: BadgeTone } = issued
    ? { label: texts.pending, tone: 'amber' }
    : inviting
      ? { label: texts.newInvitation, tone: 'info' }
      : empty
        ? { label: texts.noAccess, tone: 'neutral' }
        : archived
          ? { label: texts.paused, tone: 'neutral' }
          : {
              label: texts.counts(accesses.length, invitation ? 1 : 0),
              tone: invitation ? 'amber' : 'primary',
            };

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-card border bg-surface px-6 py-5.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id={titleId}
          className="m-0 flex items-center gap-2 text-section font-bold"
        >
          <SmartphoneIcon aria-hidden className="size-5" />
          {texts.title}
        </h2>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>

      {actionFailed && (
        <FormAlert title={texts.actionFailed}>
          {texts.actionFailedDescription}
        </FormAlert>
      )}

      {issued ? (
        <IssuedLink
          invitation={issued.invitation}
          link={issued.link}
          emailEnabled={emailEnabled}
          onDone={props.onDismissIssued}
        />
      ) : inviting ? (
        <InviteForm
          patientSex={props.patientSex}
          emailEnabled={emailEnabled}
          busy={props.inviteBusy}
          serverError={props.inviteError}
          defaultValues={props.inviteDefaults}
          onSubmit={props.onInvite}
          onCancel={props.onCancelInvite}
        />
      ) : empty ? (
        <div className="flex flex-col gap-3">
          <p className="m-0">{texts.nobodyYet(props.patientFirstName)}</p>
          <p className="m-0 text-meta">{texts.whatTheySee}</p>
          {canManage && (
            <div>
              <Button type="button" onClick={props.onStartInvite}>
                <MailIcon aria-hidden />
                {texts.invite}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          {archived && accesses.length > 0 && (
            <p className="m-0">
              {texts.pausedAccess(props.patientFirstName, props.patientSex)}
            </p>
          )}
          {archived && invitation && (
            <p className="m-0">{texts.pausedInvitation(props.patientSex)}</p>
          )}
          <ul className="m-0 flex list-none flex-col p-0">
            {accesses.map((access) => (
              <AccessRow
                key={access.id}
                access={access}
                canManage={canManage}
                busy={props.actionBusy}
                onRevoke={() => setAccessToRevoke(access)}
              />
            ))}
            {invitation && (
              <PendingRow
                invitation={invitation}
                canManage={canManage}
                emailEnabled={emailEnabled}
                busy={props.actionBusy}
                onResend={() => props.onResend(invitation.id)}
                onCancel={() => setCancelling(true)}
              />
            )}
          </ul>
          {canManage && (
            <div className="flex flex-col gap-2">
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={invitation !== null}
                  aria-describedby={invitation ? blockedId : undefined}
                  onClick={props.onStartInvite}
                >
                  <MailIcon aria-hidden />
                  {texts.inviteAnother}
                </Button>
              </div>
              {invitation && (
                <p
                  id={blockedId}
                  className="m-0 text-meta text-muted-foreground"
                >
                  {texts.inviteAnotherBlocked}
                </p>
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={accessToRevoke !== null}
        onOpenChange={(open) => {
          if (!open) setAccessToRevoke(null);
        }}
        title={accessToRevoke ? texts.revokeTitle(accessToRevoke.name) : ''}
        confirmLabel={texts.revokeConfirm}
        cancelLabel={texts.goBack}
        busy={props.actionBusy}
        onConfirm={() => {
          if (accessToRevoke) {
            void props
              .onRevoke(accessToRevoke.id)
              .finally(() => setAccessToRevoke(null));
          }
        }}
      >
        {accessToRevoke
          ? texts.revokeDescription(accessToRevoke.name, props.patientFirstName)
          : ''}
      </ConfirmDialog>

      <ConfirmDialog
        open={cancelling && invitation !== null}
        onOpenChange={setCancelling}
        title={texts.cancelTitle}
        confirmLabel={texts.cancelInvitation}
        cancelLabel={texts.goBack}
        busy={props.actionBusy}
        onConfirm={() => {
          if (invitation) {
            void props
              .onCancelInvitation(invitation.id)
              .finally(() => setCancelling(false));
          }
        }}
      >
        {invitation ? texts.cancelDescription(invitation.invitedEmail) : ''}
      </ConfirmDialog>
    </section>
  );
}

function AccessRow({
  access,
  canManage,
  busy,
  onRevoke,
}: {
  access: PortalAccess;
  canManage: boolean;
  busy?: boolean;
  onRevoke: () => void;
}) {
  const { portalAccess: texts } = t;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-divider py-3.5">
      <RowAvatar text={access.name} />
      <div className="min-w-[10rem] flex-[1.3]">
        <p className="m-0 font-bold">{access.name}</p>
        <p className="m-0 text-meta text-muted-foreground">
          {texts.relationship[access.relationship]}
        </p>
      </div>
      <dl className="m-0 grid min-w-0 flex-[3] grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[1.6fr_1fr_1fr]">
        <div className="min-w-0">
          <dt className="text-meta text-muted-foreground">{texts.email}</dt>
          <dd className="m-0 break-all">{access.email}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">
            {texts.activeSince}
          </dt>
          <dd className="m-0">{formatDate(access.activeSince)}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">
            {texts.lastAccess}
          </dt>
          <dd className="m-0">
            {access.lastAccessedAt
              ? formatDateOrToday(access.lastAccessedAt)
              : texts.neverAccessed}
          </dd>
        </div>
      </dl>
      {canManage && (
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={busy}
          aria-label={texts.revokeOf(access.name)}
          onClick={onRevoke}
        >
          <BanIcon aria-hidden />
          {texts.revoke}
        </Button>
      )}
    </li>
  );
}

function PendingRow({
  invitation,
  canManage,
  emailEnabled,
  busy,
  onResend,
  onCancel,
}: {
  invitation: PortalInvitation;
  canManage: boolean;
  emailEnabled: boolean;
  busy?: boolean;
  onResend: () => void;
  onCancel: () => void;
}) {
  const { portalAccess: texts } = t;
  const describe = emailEnabled
    ? texts.pendingSentEmail
    : texts.pendingSentLink;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-t border-divider py-3.5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <RowAvatar text={invitation.invitedEmail} />
        <div className="min-w-0 flex-1">
          <p className="m-0 font-bold break-all">{invitation.invitedEmail}</p>
          <p className="m-0 text-meta text-muted-foreground">
            {describe(
              texts.relationship[invitation.inviteeType],
              formatDate(invitation.sentAt),
              formatDate(invitation.expiresAt),
            )}
          </p>
        </div>
        <Badge tone="amber">{texts.pending}</Badge>
      </div>
      {canManage && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="text-primary hover:text-primary"
            disabled={busy}
            onClick={onResend}
          >
            <RotateCwIcon aria-hidden />
            {emailEnabled ? texts.resendEmail : texts.resendLink}
          </Button>
          <Button
            type="button"
            variant="text"
            className="text-rust hover:text-rust"
            disabled={busy}
            onClick={onCancel}
          >
            {texts.cancelInvitation}
          </Button>
        </div>
      )}
    </li>
  );
}

/** Two letters from a name or an email's local part, e.g. «AH», «RH». */
export function rowInitials(text: string): string {
  const words = text
    .split('@')[0]
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters =
    words.length > 1
      ? `${words[0].charAt(0)}${words[words.length - 1].charAt(0)}`
      : (words[0] ?? '').slice(0, 2);
  return letters.toLocaleUpperCase('es');
}

function RowAvatar({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-meta font-bold text-primary"
    >
      {rowInitials(text)}
    </span>
  );
}
