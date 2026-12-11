import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AcceptedPortalInvitation,
  type AuthUser,
  type CreatePortalInvitationInput,
  normalizeEmail,
  type Patient,
  type PendingPortalInvitation,
  PORTAL_INVITATION_TTL_DAYS,
  type PortalInvitationClosedState,
  type PortalInvitationLookup,
  type PortalInviteeType,
  type PortalInvitationWithLink,
} from '@nutri/schemas';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  isWellFormedOpaqueToken,
} from '../../auth/tokens/opaque-token';
import { CLOCK, type Clock } from '../../common/clock/clock';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import {
  type Transaction,
  TransactionRunner,
} from '../../database/transaction-runner';
import { portalInvitationUrl } from '../../mail/mail-templates';
import { MailDeliveryError, MailService } from '../../mail/mail.service';
import { ClinicsService } from '../clinics/clinics.service';
import { PatientsService } from '../patients/patients.service';
import { PatientAccessService } from './patient-access.service';
import {
  InvitationClosedError,
  InvitationEmailMismatchError,
} from './portal-invitation-errors';
import { toPortalInvitation } from './portal-invitations.mapper';
import {
  type InvitationByToken,
  type PortalInvitationRow,
  PortalInvitationsRepository,
} from './portal-invitations.repository';

/** A pending invitation, locked for acceptance (see `claim`). */
export interface ClaimedInvitation {
  id: string;
  patientId: string;
  invitedEmail: string;
  inviteeType: PortalInviteeType;
  createdByUserId: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Who sends the invitation, as the email and the access checks need it. */
interface Inviter {
  user: AuthUser;
  clinicName: string;
}

/**
 * Portal invitations (docs/portal.md). Clinic side: create, read the pending
 * one, resend and cancel. Invitee side: the public lookup, and `claim` /
 * `complete`, which the auth module runs inside the transaction that also
 * creates or resolves the account (this module cannot import auth). The raw
 * token exists only in the create and resend responses and in the email.
 */
@Injectable()
export class PortalInvitationsService {
  private readonly logger = new Logger(PortalInvitationsService.name);

  constructor(
    private readonly repository: PortalInvitationsRepository,
    private readonly patients: PatientsService,
    private readonly clinics: ClinicsService,
    private readonly patientAccess: PatientAccessService,
    private readonly mail: MailService,
    private readonly transactions: TransactionRunner,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * What the public invitation page shows for a link. A closed link carries
   * only its state. Read-only: nothing changes, whoever asks.
   */
  async lookup(token: string): Promise<PortalInvitationLookup> {
    const invitation = await this.findByToken(token);
    const state = invitationState(invitation, this.clock.now());
    if (state !== 'pending' || !invitation) {
      return {
        state: state === 'pending' ? 'invalid' : state,
        invitation: null,
      };
    }
    return {
      state: 'pending',
      invitation: {
        inviterName: invitation.inviterName,
        clinicName: invitation.clinicName,
        patientFirstName: invitation.patientFirstName,
        inviteeType: invitation.inviteeType,
        invitedEmail: invitation.invitedEmail,
        expiresAt: invitation.expiresAt.toISOString(),
      },
    };
  }

  /**
   * Locks a pending invitation inside the acceptance transaction and returns
   * it; otherwise throws `InvitationClosedError` with its state. The lock
   * makes two acceptances of one token run one after the other.
   */
  async claim(token: string, tx: Transaction): Promise<ClaimedInvitation> {
    const invitation = await this.findByToken(token, tx);
    const state = invitationState(invitation, this.clock.now());
    if (state !== 'pending' || !invitation) {
      throw new InvitationClosedError(state === 'pending' ? 'invalid' : state);
    }
    return {
      id: invitation.id,
      patientId: invitation.patientId,
      invitedEmail: invitation.invitedEmail,
      inviteeType: invitation.inviteeType,
      createdByUserId: invitation.createdByUserId,
    };
  }

  /**
   * Turns a claimed invitation into a grant for `user`, in the same
   * transaction: the user's email must be the invited one (D4). Grants first,
   * then marks the invitation accepted with a conditional update.
   */
  async complete(
    invitation: ClaimedInvitation,
    user: { id: string; email: string },
    tx: Transaction,
  ): Promise<AcceptedPortalInvitation> {
    if (normalizeEmail(user.email) !== invitation.invitedEmail) {
      throw new InvitationEmailMismatchError();
    }
    const now = this.clock.now();
    await this.patientAccess.grant(
      {
        userId: user.id,
        patientId: invitation.patientId,
        relationship: invitation.inviteeType,
        invitedByUserId: invitation.createdByUserId,
      },
      now,
      tx,
    );
    if (!(await this.repository.markAccepted(invitation.id, now, tx))) {
      throw new InvitationClosedError('used');
    }
    return { patientId: invitation.patientId };
  }

  /** `claim` and `complete` for a user who already has an account. */
  async accept(
    token: string,
    user: { id: string; email: string },
    tx: Transaction,
  ): Promise<AcceptedPortalInvitation> {
    return this.complete(await this.claim(token, tx), user, tx);
  }

  /** A malformed token never reaches the database. */
  private findByToken(
    token: string,
    tx?: Transaction,
  ): Promise<InvitationByToken | null> {
    if (!isWellFormedOpaqueToken(token)) {
      return Promise.resolve(null);
    }
    return this.repository.findByTokenHash(hashOpaqueToken(token), tx);
  }

  /** Any staff member can see whether an invitation is pending. */
  async getPending(
    clinicId: string,
    patientId: string,
  ): Promise<PendingPortalInvitation> {
    await this.patients.getById(clinicId, patientId);
    const row = await this.repository.findPending(
      clinicId,
      patientId,
      this.clock.now(),
    );
    return { invitation: row ? toPortalInvitation(row) : null };
  }

  async create(
    clinicId: string,
    patientId: string,
    user: AuthUser,
    input: CreatePortalInvitationInput,
  ): Promise<PortalInvitationWithLink> {
    const inviter = await this.requireManager(clinicId, user);
    const patient = await this.patients.getById(clinicId, patientId);
    assertNotArchived(patient);
    const email = normalizeEmail(input.email);
    const now = this.clock.now();
    const token = generateOpaqueToken();

    const row = await this.transactions.run(async (tx) => {
      await this.repository.closeExpired(clinicId, patientId, now, tx);
      if (await this.repository.hasAccess(clinicId, patientId, email, tx)) {
        throw new ConflictException({
          code: 'ALREADY_HAS_ACCESS',
          message: 'This email already has access to this patient',
        });
      }
      const created = await this.repository.create(
        clinicId,
        {
          patientId,
          invitedEmail: email,
          inviteeType: input.inviteeType,
          tokenHash: hashOpaqueToken(token),
          sentAt: now,
          expiresAt: expiryFrom(now),
          createdByUserId: user.id,
        },
        tx,
      );
      if (!created) {
        throw invitationPending();
      }
      return created;
    });

    await this.sendEmail(row, token, patient, inviter);
    return this.withLink(row, token);
  }

  /** A new link and expiry; the previous link stops working. */
  async resend(
    clinicId: string,
    patientId: string,
    invitationId: string,
    user: AuthUser,
  ): Promise<PortalInvitationWithLink> {
    const inviter = await this.requireManager(clinicId, user);
    const patient = await this.patients.getById(clinicId, patientId);
    assertNotArchived(patient);
    const now = this.clock.now();
    const token = generateOpaqueToken();

    const row = await this.repository.replaceToken(
      clinicId,
      patientId,
      invitationId,
      {
        tokenHash: hashOpaqueToken(token),
        sentAt: now,
        expiresAt: expiryFrom(now),
      },
      now,
    );
    if (!row) {
      throw invitationNotFound();
    }

    await this.sendEmail(row, token, patient, inviter);
    return this.withLink(row, token);
  }

  async cancel(
    clinicId: string,
    patientId: string,
    invitationId: string,
    user: AuthUser,
  ): Promise<void> {
    await this.requireManager(clinicId, user);
    await this.patients.getById(clinicId, patientId);
    const cancelled = await this.repository.cancel(
      clinicId,
      patientId,
      invitationId,
      this.clock.now(),
    );
    if (!cancelled) {
      throw invitationNotFound();
    }
  }

  /**
   * Owners and nutritionists invite (D9); assistants do not. Checked before
   * anything about the patient, so a 403 reveals nothing about it.
   */
  private async requireManager(
    clinicId: string,
    user: AuthUser,
  ): Promise<Inviter> {
    const memberships = await this.clinics.listMembershipsForUser(user.id);
    const membership = memberships.find((item) => item.clinicId === clinicId);
    if (!membership || membership.role === 'assistant') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only owners and nutritionists manage portal invitations',
      });
    }
    return { user, clinicName: membership.clinicName };
  }

  private withLink(
    row: PortalInvitationRow,
    token: string,
  ): PortalInvitationWithLink {
    return {
      invitation: toPortalInvitation(row),
      link: portalInvitationUrl(this.config.APP_ORIGIN, token),
    };
  }

  /**
   * After the transaction, and only while email auth is on (D2): until then
   * the copied link is the only channel. A delivery failure does not fail the
   * request, since the caller already has the link; the log holds only the
   * transport code.
   */
  private async sendEmail(
    row: PortalInvitationRow,
    token: string,
    patient: Patient,
    inviter: Inviter,
  ): Promise<void> {
    if (!this.config.EMAIL_AUTH_ENABLED) {
      return;
    }
    try {
      await this.mail.send('portal-invitation', row.invitedEmail, {
        name: row.inviteeType === 'self' ? patient.firstName : null,
        inviteeType: row.inviteeType,
        inviterName: inviter.user.name,
        clinicName: inviter.clinicName,
        patientFirstName: patient.firstName,
        token,
        expiresInDays: PORTAL_INVITATION_TTL_DAYS,
      });
    } catch (error) {
      if (!(error instanceof MailDeliveryError)) {
        throw error;
      }
      this.logger.error(error.message);
    }
  }
}

/**
 * The state of the invitation behind a link (docs/portal.md):
 * - unknown token (never issued, or replaced by a resend), a soft-deleted
 *   patient or an archived one: `invalid` (an archived patient's link works
 *   again after a restore, while it has not expired);
 * - accepted: `used`;
 * - cancelled by the clinic before it expired: `invalid`;
 * - past `expires_at`: `expired`, also when a later invitation closed it
 *   (that close is recorded as a cancel after the expiry);
 * - otherwise `pending`.
 */
export function invitationState(
  invitation: InvitationByToken | null,
  now: Date,
): 'pending' | PortalInvitationClosedState {
  if (!invitation || invitation.patientDeleted || invitation.patientArchived) {
    return 'invalid';
  }
  if (invitation.acceptedAt) {
    return 'used';
  }
  if (invitation.cancelledAt && invitation.cancelledAt < invitation.expiresAt) {
    return 'invalid';
  }
  if (invitation.expiresAt <= now) {
    return 'expired';
  }
  return invitation.cancelledAt ? 'invalid' : 'pending';
}

function expiryFrom(now: Date): Date {
  return new Date(now.getTime() + PORTAL_INVITATION_TTL_DAYS * DAY_MS);
}

/**
 * An archived patient cannot be invited (nor a link resent): the portal would
 * not show them. Restore the patient first.
 */
function assertNotArchived(patient: Patient): void {
  if (patient.archivedAt !== null) {
    throw new ConflictException({
      code: 'PATIENT_ARCHIVED',
      message: 'The patient is archived',
    });
  }
}

function invitationPending(): ConflictException {
  return new ConflictException({
    code: 'INVITATION_PENDING',
    message: 'The patient already has a pending invitation',
  });
}

function invitationNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'NOT_FOUND',
    message: 'Invitation not found',
  });
}
