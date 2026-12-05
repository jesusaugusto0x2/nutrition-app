import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AuthUser,
  type CreatePortalInvitationInput,
  normalizeEmail,
  type Patient,
  type PendingPortalInvitation,
  PORTAL_INVITATION_TTL_DAYS,
  type PortalInvitationWithLink,
} from '@nutri/schemas';
import {
  generateOpaqueToken,
  hashOpaqueToken,
} from '../../auth/tokens/opaque-token';
import { CLOCK, type Clock } from '../../common/clock/clock';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { TransactionRunner } from '../../database/transaction-runner';
import { portalInvitationUrl } from '../../mail/mail-templates';
import { MailDeliveryError, MailService } from '../../mail/mail.service';
import { ClinicsService } from '../clinics/clinics.service';
import { PatientsService } from '../patients/patients.service';
import { toPortalInvitation } from './portal-invitations.mapper';
import {
  type PortalInvitationRow,
  PortalInvitationsRepository,
} from './portal-invitations.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Who sends the invitation, as the email and the access checks need it. */
interface Inviter {
  user: AuthUser;
  clinicName: string;
}

/**
 * Portal invitations, clinic side (docs/portal.md): create, read the pending
 * one, resend and cancel. Accepting an invitation is #132. The raw token
 * exists only in the create and resend responses and in the email.
 */
@Injectable()
export class PortalInvitationsService {
  private readonly logger = new Logger(PortalInvitationsService.name);

  constructor(
    private readonly repository: PortalInvitationsRepository,
    private readonly patients: PatientsService,
    private readonly clinics: ClinicsService,
    private readonly mail: MailService,
    private readonly transactions: TransactionRunner,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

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

function expiryFrom(now: Date): Date {
  return new Date(now.getTime() + PORTAL_INVITATION_TTL_DAYS * DAY_MS);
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
