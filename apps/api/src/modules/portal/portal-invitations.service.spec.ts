import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AuthUser, MembershipRole } from '@nutri/schemas';
import { hashOpaqueToken } from '../../auth/tokens/opaque-token';
import { CLOCK } from '../../common/clock/clock';
import { APP_CONFIG } from '../../config/app-config';
import { TransactionRunner } from '../../database/transaction-runner';
import { MailDeliveryError, MailService } from '../../mail/mail.service';
import { ClinicsService } from '../clinics/clinics.service';
import { PatientsService } from '../patients/patients.service';
import { PatientAccessService } from './patient-access.service';
import {
  InvitationClosedError,
  InvitationEmailMismatchError,
} from './portal-invitation-errors';
import type {
  InvitationByToken,
  PortalInvitationRow,
} from './portal-invitations.repository';
import { PortalInvitationsRepository } from './portal-invitations.repository';
import {
  invitationState,
  PortalInvitationsService,
} from './portal-invitations.service';

/** A well-formed token: 43 base64url characters. */
const TOKEN = 'A'.repeat(43);

const CLINIC_ID = '00000000-0000-4000-8000-000000000001';
const PATIENT_ID = '00000000-0000-4000-8000-000000000010';
const INVITATION_ID = '00000000-0000-4000-8000-000000000020';
const NOW = new Date('2026-12-05T12:00:00.000Z');
const IN_SEVEN_DAYS = new Date('2026-12-12T12:00:00.000Z');
const ORIGIN = 'https://app.example.com';
const TX = Symbol('tx');

const user: AuthUser = {
  id: '00000000-0000-4000-8000-000000000003',
  email: 'carmen@example.com',
  name: 'Carmen Rojas',
  emailVerified: true,
};

const patient = {
  id: PATIENT_ID,
  firstName: 'Laura',
  lastName: 'Méndez',
  archivedAt: null as string | null,
};

function row(
  overrides: Partial<PortalInvitationRow> = {},
): PortalInvitationRow {
  return {
    id: INVITATION_ID,
    createdAt: NOW,
    updatedAt: NOW,
    patientId: PATIENT_ID,
    clinicId: CLINIC_ID,
    invitedEmail: 'laura@example.com',
    inviteeType: 'self',
    tokenHash: 'stored-hash',
    sentAt: NOW,
    expiresAt: IN_SEVEN_DAYS,
    acceptedAt: null,
    cancelledAt: null,
    createdByUserId: user.id,
    ...overrides,
  };
}

describe('PortalInvitationsService', () => {
  const repository = {
    findPending: vi.fn(),
    closeExpired: vi.fn(),
    create: vi.fn(),
    replaceToken: vi.fn(),
    cancel: vi.fn(),
    hasAccess: vi.fn(),
    findByTokenHash: vi.fn(),
    markAccepted: vi.fn(),
  };
  const patientAccess = { grant: vi.fn() };
  const patients = { getById: vi.fn() };
  const clinics = { listMembershipsForUser: vi.fn() };
  const mail = { send: vi.fn() };
  const transactions = {
    run: vi.fn((work: (tx: unknown) => Promise<unknown>) => work(TX)),
  };
  const config = { APP_ORIGIN: ORIGIN, EMAIL_AUTH_ENABLED: true };
  let service: PortalInvitationsService;

  function asRole(role: MembershipRole) {
    clinics.listMembershipsForUser.mockResolvedValue([
      { clinicId: CLINIC_ID, clinicName: 'Nutrición Rojas', role },
    ]);
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    config.EMAIL_AUTH_ENABLED = true;
    asRole('nutritionist');
    patients.getById.mockResolvedValue(patient);
    repository.hasAccess.mockResolvedValue(false);
    repository.create.mockResolvedValue(row());
    mail.send.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      providers: [
        PortalInvitationsService,
        { provide: PortalInvitationsRepository, useValue: repository },
        { provide: PatientsService, useValue: patients },
        { provide: ClinicsService, useValue: clinics },
        { provide: PatientAccessService, useValue: patientAccess },
        { provide: MailService, useValue: mail },
        { provide: TransactionRunner, useValue: transactions },
        { provide: CLOCK, useValue: { now: () => NOW } },
        { provide: APP_CONFIG, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(PortalInvitationsService);
  });

  describe('create', () => {
    const input = { inviteeType: 'self' as const, email: 'laura@example.com' };

    it('stores only the hash of the token and returns the link once', async () => {
      const result = await service.create(CLINIC_ID, PATIENT_ID, user, input);

      const [, stored] = repository.create.mock.calls[0];
      const token = result.link.slice(`${ORIGIN}/invitacion/`.length);
      expect(result.link.startsWith(`${ORIGIN}/invitacion/`)).toBe(true);
      expect(stored).toMatchObject({
        patientId: PATIENT_ID,
        invitedEmail: 'laura@example.com',
        inviteeType: 'self',
        tokenHash: hashOpaqueToken(token),
        sentAt: NOW,
        expiresAt: IN_SEVEN_DAYS,
        createdByUserId: user.id,
      });
      expect(JSON.stringify(stored)).not.toContain(token);
      expect(result.invitation).toEqual({
        id: INVITATION_ID,
        inviteeType: 'self',
        invitedEmail: 'laura@example.com',
        sentAt: NOW.toISOString(),
        expiresAt: IN_SEVEN_DAYS.toISOString(),
      });
      expect(result.invitation).not.toHaveProperty('tokenHash');
    });

    it('closes an expired invitation and checks access inside the transaction', async () => {
      await service.create(CLINIC_ID, PATIENT_ID, user, input);

      expect(repository.closeExpired).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        NOW,
        TX,
      );
      expect(repository.hasAccess).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        'laura@example.com',
        TX,
      );
      expect(repository.create).toHaveBeenCalledWith(
        CLINIC_ID,
        expect.anything(),
        TX,
      );
    });

    it('emails the link after the transaction, greeting a patient by name', async () => {
      transactions.run.mockImplementationOnce(async (work) => {
        const result = await work(TX);
        expect(mail.send).not.toHaveBeenCalled();
        return result;
      });

      const result = await service.create(CLINIC_ID, PATIENT_ID, user, input);

      expect(mail.send).toHaveBeenCalledWith(
        'portal-invitation',
        'laura@example.com',
        {
          name: 'Laura',
          inviteeType: 'self',
          inviterName: 'Carmen Rojas',
          clinicName: 'Nutrición Rojas',
          patientFirstName: 'Laura',
          token: result.link.slice(`${ORIGIN}/invitacion/`.length),
          expiresInDays: 7,
        },
      );
    });

    it('greets a guardian without a name', async () => {
      repository.create.mockResolvedValue(row({ inviteeType: 'guardian' }));

      await service.create(CLINIC_ID, PATIENT_ID, user, {
        inviteeType: 'guardian',
        email: 'andrea@example.com',
      });

      expect(mail.send).toHaveBeenCalledWith(
        'portal-invitation',
        'laura@example.com',
        expect.objectContaining({ name: null, inviteeType: 'guardian' }),
      );
    });

    it('sends no email while email auth is off', async () => {
      config.EMAIL_AUTH_ENABLED = false;

      const result = await service.create(CLINIC_ID, PATIENT_ID, user, input);

      expect(mail.send).not.toHaveBeenCalled();
      expect(result.link).toContain('/invitacion/');
    });

    it('still returns the link when the email cannot be delivered', async () => {
      mail.send.mockRejectedValue(
        new MailDeliveryError('portal-invitation', 'ECONNECTION'),
      );

      await expect(
        service.create(CLINIC_ID, PATIENT_ID, user, input),
      ).resolves.toHaveProperty('link');
    });

    it('lets the owner invite', async () => {
      asRole('owner');

      await expect(
        service.create(CLINIC_ID, PATIENT_ID, user, input),
      ).resolves.toHaveProperty('link');
    });

    it('refuses an assistant before looking at the patient', async () => {
      asRole('assistant');

      await expect(
        service.create(CLINIC_ID, PATIENT_ID, user, input),
      ).rejects.toThrow(ForbiddenException);
      expect(patients.getById).not.toHaveBeenCalled();
      expect(repository.create).not.toHaveBeenCalled();
    });

    it("returns 404 for another clinic's patient", async () => {
      patients.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.create(CLINIC_ID, PATIENT_ID, user, input),
      ).rejects.toThrow(NotFoundException);
      expect(transactions.run).not.toHaveBeenCalled();
    });

    it('refuses an email that already has access to the patient', async () => {
      repository.hasAccess.mockResolvedValue(true);

      await expect(
        service.create(CLINIC_ID, PATIENT_ID, user, input),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'ALREADY_HAS_ACCESS' }),
      });
      expect(repository.create).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('refuses a second pending invitation', async () => {
      repository.create.mockResolvedValue(null);

      const promise = service.create(CLINIC_ID, PATIENT_ID, user, input);

      await expect(promise).rejects.toThrow(ConflictException);
      await expect(promise).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'INVITATION_PENDING' }),
      });
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('refuses an archived patient before writing anything', async () => {
      patients.getById.mockResolvedValue({
        ...patient,
        archivedAt: '2026-12-01T10:00:00.000Z',
      });

      const promise = service.create(CLINIC_ID, PATIENT_ID, user, input);

      await expect(promise).rejects.toThrow(ConflictException);
      await expect(promise).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'PATIENT_ARCHIVED' }),
      });
      expect(transactions.run).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });
  });

  describe('getPending', () => {
    it('returns the pending invitation without its link', async () => {
      repository.findPending.mockResolvedValue(row());

      const result = await service.getPending(CLINIC_ID, PATIENT_ID);

      expect(repository.findPending).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        NOW,
      );
      expect(result.invitation).toMatchObject({ id: INVITATION_ID });
      expect(JSON.stringify(result)).not.toContain('stored-hash');
    });

    it('returns null when nothing is pending', async () => {
      repository.findPending.mockResolvedValue(null);

      await expect(service.getPending(CLINIC_ID, PATIENT_ID)).resolves.toEqual({
        invitation: null,
      });
    });

    it("returns 404 for another clinic's patient", async () => {
      patients.getById.mockRejectedValue(new NotFoundException());

      await expect(service.getPending(CLINIC_ID, PATIENT_ID)).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.findPending).not.toHaveBeenCalled();
    });
  });

  describe('resend', () => {
    it('replaces the token, resets the expiry and returns the new link', async () => {
      repository.replaceToken.mockResolvedValue(row());

      const result = await service.resend(
        CLINIC_ID,
        PATIENT_ID,
        INVITATION_ID,
        user,
      );

      const token = result.link.slice(`${ORIGIN}/invitacion/`.length);
      expect(repository.replaceToken).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        INVITATION_ID,
        {
          tokenHash: hashOpaqueToken(token),
          sentAt: NOW,
          expiresAt: IN_SEVEN_DAYS,
        },
        NOW,
      );
      expect(mail.send).toHaveBeenCalledTimes(1);
    });

    it('returns 404 when the invitation is not pending in this clinic', async () => {
      repository.replaceToken.mockResolvedValue(null);

      await expect(
        service.resend(CLINIC_ID, PATIENT_ID, INVITATION_ID, user),
      ).rejects.toThrow(NotFoundException);
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('refuses an archived patient without a new link', async () => {
      patients.getById.mockResolvedValue({
        ...patient,
        archivedAt: '2026-12-01T10:00:00.000Z',
      });

      await expect(
        service.resend(CLINIC_ID, PATIENT_ID, INVITATION_ID, user),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'PATIENT_ARCHIVED' }),
      });
      expect(repository.replaceToken).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('refuses an assistant', async () => {
      asRole('assistant');

      await expect(
        service.resend(CLINIC_ID, PATIENT_ID, INVITATION_ID, user),
      ).rejects.toThrow(ForbiddenException);
      expect(repository.replaceToken).not.toHaveBeenCalled();
    });
  });

  describe('cancel', () => {
    it('cancels a pending invitation', async () => {
      repository.cancel.mockResolvedValue(true);

      await service.cancel(CLINIC_ID, PATIENT_ID, INVITATION_ID, user);

      expect(repository.cancel).toHaveBeenCalledWith(
        CLINIC_ID,
        PATIENT_ID,
        INVITATION_ID,
        NOW,
      );
    });

    it('returns 404 when there is nothing to cancel', async () => {
      repository.cancel.mockResolvedValue(false);

      await expect(
        service.cancel(CLINIC_ID, PATIENT_ID, INVITATION_ID, user),
      ).rejects.toThrow(NotFoundException);
    });

    it('refuses an assistant', async () => {
      asRole('assistant');

      await expect(
        service.cancel(CLINIC_ID, PATIENT_ID, INVITATION_ID, user),
      ).rejects.toThrow(ForbiddenException);
      expect(repository.cancel).not.toHaveBeenCalled();
    });

    it('refuses a user without a membership in the clinic', async () => {
      clinics.listMembershipsForUser.mockResolvedValue([]);

      await expect(
        service.cancel(CLINIC_ID, PATIENT_ID, INVITATION_ID, user),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('lookup', () => {
    it('shows the preview of a pending invitation, found by the hash', async () => {
      repository.findByTokenHash.mockResolvedValue(byToken());

      await expect(service.lookup(TOKEN)).resolves.toEqual({
        state: 'pending',
        invitation: {
          inviterName: 'Carmen Rojas',
          clinicName: 'Nutrición Rojas',
          patientFirstName: 'Laura',
          inviteeType: 'self',
          invitedEmail: 'laura@example.com',
          expiresAt: IN_SEVEN_DAYS.toISOString(),
        },
      });
      expect(repository.findByTokenHash).toHaveBeenCalledWith(
        hashOpaqueToken(TOKEN),
        undefined,
      );
    });

    it.each([
      ['expired', { expiresAt: NOW }],
      ['used', { acceptedAt: NOW }],
      ['invalid', { cancelledAt: NOW }],
    ] as const)('shows only the state of a %s link', async (state, fields) => {
      repository.findByTokenHash.mockResolvedValue(byToken(fields));

      await expect(service.lookup(TOKEN)).resolves.toEqual({
        state,
        invitation: null,
      });
    });

    it('treats an unknown token as invalid', async () => {
      repository.findByTokenHash.mockResolvedValue(null);

      await expect(service.lookup(TOKEN)).resolves.toEqual({
        state: 'invalid',
        invitation: null,
      });
    });

    it('never queries a malformed token', async () => {
      await expect(service.lookup('not a token')).resolves.toEqual({
        state: 'invalid',
        invitation: null,
      });
      expect(repository.findByTokenHash).not.toHaveBeenCalled();
    });
  });

  describe('claim and complete', () => {
    const invitee = { id: '00000000-0000-4000-8000-000000000030' };

    it('locks the invitation in the transaction, grants and marks it accepted', async () => {
      repository.findByTokenHash.mockResolvedValue(byToken());
      repository.markAccepted.mockResolvedValue(true);

      await expect(
        service.accept(
          TOKEN,
          { id: invitee.id, email: 'Laura@Example.com' },
          TX as never,
        ),
      ).resolves.toEqual({ patientId: PATIENT_ID });

      expect(repository.findByTokenHash).toHaveBeenCalledWith(
        hashOpaqueToken(TOKEN),
        TX,
      );
      expect(patientAccess.grant).toHaveBeenCalledWith(
        {
          userId: invitee.id,
          patientId: PATIENT_ID,
          relationship: 'self',
          invitedByUserId: user.id,
        },
        NOW,
        TX,
      );
      expect(repository.markAccepted).toHaveBeenCalledWith(
        INVITATION_ID,
        NOW,
        TX,
      );
    });

    it('refuses another email before granting anything', async () => {
      repository.findByTokenHash.mockResolvedValue(byToken());

      await expect(
        service.accept(
          TOKEN,
          { id: invitee.id, email: 'someone.else@example.com' },
          TX as never,
        ),
      ).rejects.toThrow(InvitationEmailMismatchError);
      expect(patientAccess.grant).not.toHaveBeenCalled();
      expect(repository.markAccepted).not.toHaveBeenCalled();
    });

    it.each([
      ['expired', { expiresAt: NOW }],
      ['used', { acceptedAt: NOW }],
      ['invalid', { cancelledAt: NOW }],
    ] as const)('refuses a %s link', async (state, fields) => {
      repository.findByTokenHash.mockResolvedValue(byToken(fields));

      const error = await service
        .claim(TOKEN, TX as never)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(InvitationClosedError);
      expect((error as InvitationClosedError).state).toBe(state);
    });

    it('reports the link as used when the conditional update loses', async () => {
      repository.findByTokenHash.mockResolvedValue(byToken());
      repository.markAccepted.mockResolvedValue(false);

      await expect(
        service.accept(
          TOKEN,
          { id: invitee.id, email: 'laura@example.com' },
          TX as never,
        ),
      ).rejects.toThrow(InvitationClosedError);
    });
  });
});

describe('invitationState', () => {
  const now = new Date('2026-12-05T12:00:00.000Z');

  it('is pending while open and ahead of its expiry', () => {
    expect(invitationState(byToken(), now)).toBe('pending');
  });

  it('is invalid for an unknown token or a deleted or archived patient', () => {
    expect(invitationState(null, now)).toBe('invalid');
    expect(invitationState(byToken({ patientArchived: true }), now)).toBe(
      'invalid',
    );
    expect(invitationState(byToken({ patientDeleted: true }), now)).toBe(
      'invalid',
    );
  });

  it('is used once accepted, even after the expiry', () => {
    expect(
      invitationState(
        byToken({ acceptedAt: now, expiresAt: new Date('2026-12-01') }),
        now,
      ),
    ).toBe('used');
  });

  it('is invalid when the clinic cancelled it before it expired', () => {
    expect(
      invitationState(
        byToken({
          cancelledAt: new Date('2026-12-02'),
          expiresAt: new Date('2026-12-04'),
        }),
        now,
      ),
    ).toBe('invalid');
  });

  it('stays expired when a later invitation closed it after the expiry', () => {
    expect(
      invitationState(
        byToken({
          cancelledAt: new Date('2026-12-05'),
          expiresAt: new Date('2026-12-04'),
        }),
        now,
      ),
    ).toBe('expired');
  });
});

function byToken(
  overrides: Partial<InvitationByToken> = {},
): InvitationByToken {
  return {
    id: INVITATION_ID,
    patientId: PATIENT_ID,
    clinicId: CLINIC_ID,
    invitedEmail: 'laura@example.com',
    inviteeType: 'self',
    expiresAt: IN_SEVEN_DAYS,
    acceptedAt: null,
    cancelledAt: null,
    createdByUserId: user.id,
    inviterName: 'Carmen Rojas',
    clinicName: 'Nutrición Rojas',
    patientFirstName: 'Laura',
    patientDeleted: false,
    patientArchived: false,
    ...overrides,
  };
}
