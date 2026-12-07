import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '@nutri/schemas';
import { TransactionRunner } from '../../database/transaction-runner';
import { MailService } from '../../mail/mail.service';
import { InvitationClosedError } from '../../modules/portal/portal-invitation-errors';
import { PortalInvitationsService } from '../../modules/portal/portal-invitations.service';
import { CredentialsRepository } from '../credentials/credentials.repository';
import { EmailVerificationService } from '../email-verification/email-verification.service';
import { PasswordHasher } from '../passwords/password-hasher';
import { PortalInvitationAcceptanceService } from './portal-invitation-acceptance.service';

const TOKEN = 'invitation-token';
const TX = Symbol('tx');
const PASSWORD = 'a long enough passphrase';

const claimed = {
  id: 'invitation',
  patientId: 'patient',
  invitedEmail: 'rosa@example.com',
  inviteeType: 'guardian' as const,
  createdByUserId: 'inviter',
};

const pendingLookup = {
  state: 'pending' as const,
  invitation: {
    inviterName: 'Carmen',
    clinicName: 'Nutrición Rojas',
    patientFirstName: 'Sofía',
    inviteeType: 'guardian' as const,
    invitedEmail: 'rosa@example.com',
    expiresAt: '2026-12-12T12:00:00.000Z',
  },
};

describe('PortalInvitationAcceptanceService', () => {
  const invitations = {
    lookup: vi.fn(),
    claim: vi.fn(),
    complete: vi.fn(),
    accept: vi.fn(),
  };
  const credentials = { createUnverified: vi.fn(), findByEmail: vi.fn() };
  const passwordHasher = { hash: vi.fn() };
  const emailVerification = { sendLink: vi.fn() };
  const mail = { send: vi.fn() };
  const order: string[] = [];
  const transactions = {
    run: vi.fn(async (work: (tx: unknown) => Promise<unknown>) => {
      order.push('tx:start');
      const result = await work(TX);
      order.push('tx:commit');
      return result;
    }),
  };
  let service: PortalInvitationAcceptanceService;

  beforeEach(async () => {
    vi.clearAllMocks();
    order.length = 0;
    invitations.lookup.mockResolvedValue(pendingLookup);
    invitations.claim.mockResolvedValue(claimed);
    invitations.complete.mockResolvedValue({ patientId: 'patient' });
    passwordHasher.hash.mockResolvedValue('new-hash');
    emailVerification.sendLink.mockImplementation(async () => {
      order.push('email');
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        PortalInvitationAcceptanceService,
        { provide: PortalInvitationsService, useValue: invitations },
        { provide: CredentialsRepository, useValue: credentials },
        { provide: PasswordHasher, useValue: passwordHasher },
        { provide: EmailVerificationService, useValue: emailVerification },
        { provide: MailService, useValue: mail },
        { provide: TransactionRunner, useValue: transactions },
      ],
    }).compile();
    service = moduleRef.get(PortalInvitationAcceptanceService);
  });

  describe('acceptWithPassword', () => {
    const created = { id: 'new-user', email: 'rosa@example.com', name: 'Rosa' };

    it('creates the unverified user and the grant in one transaction, then emails', async () => {
      credentials.createUnverified.mockResolvedValue(created);

      await service.acceptWithPassword(TOKEN, {
        name: 'Rosa',
        password: PASSWORD,
      });

      expect(invitations.claim).toHaveBeenCalledWith(TOKEN, TX);
      expect(credentials.createUnverified).toHaveBeenCalledWith(
        { email: 'rosa@example.com', name: 'Rosa', passwordHash: 'new-hash' },
        TX,
      );
      expect(invitations.complete).toHaveBeenCalledWith(claimed, created, TX);
      expect(emailVerification.sendLink).toHaveBeenCalledWith(created);
      // Never an email inside the transaction.
      expect(order).toEqual(['tx:start', 'tx:commit', 'email']);
    });

    it('takes the email from the invitation, never from the client', async () => {
      credentials.createUnverified.mockResolvedValue(created);

      await service.acceptWithPassword(TOKEN, {
        name: 'Rosa',
        password: PASSWORD,
        email: 'attacker@example.com',
      } as never);

      expect(credentials.createUnverified).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'rosa@example.com' }),
        TX,
      );
    });

    it('grants nothing to an existing account and notifies its owner instead', async () => {
      credentials.createUnverified.mockResolvedValue(undefined);
      credentials.findByEmail.mockResolvedValue({
        id: 'existing',
        email: 'rosa@example.com',
        name: 'Rosa Herrera',
      });

      await service.acceptWithPassword(TOKEN, {
        name: 'Rosa',
        password: PASSWORD,
      });

      expect(invitations.complete).not.toHaveBeenCalled();
      expect(emailVerification.sendLink).not.toHaveBeenCalled();
      expect(mail.send).toHaveBeenCalledWith(
        'sign-up-attempt',
        'rosa@example.com',
        { name: 'Rosa Herrera' },
      );
    });

    it('emails nothing when the invitation closed meanwhile', async () => {
      invitations.claim.mockRejectedValue(new InvitationClosedError('used'));

      await expect(
        service.acceptWithPassword(TOKEN, { name: 'Rosa', password: PASSWORD }),
      ).rejects.toThrow(InvitationClosedError);
      expect(credentials.createUnverified).not.toHaveBeenCalled();
      expect(emailVerification.sendLink).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });
  });

  describe('requestAcceptWithPassword', () => {
    it('refuses a compromised password before looking at the invitation', async () => {
      await expect(
        service.requestAcceptWithPassword(TOKEN, {
          name: 'Rosa',
          password: 'passwordpassword',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(invitations.lookup).not.toHaveBeenCalled();
    });

    it('refuses a closed link with its state', async () => {
      invitations.lookup.mockResolvedValue({
        state: 'expired',
        invitation: null,
      });

      const error = await service
        .requestAcceptWithPassword(TOKEN, { name: 'Rosa', password: PASSWORD })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(InvitationClosedError);
      expect((error as InvitationClosedError).state).toBe('expired');
      expect(transactions.run).not.toHaveBeenCalled();
    });
  });

  describe('acceptSignedIn', () => {
    it('accepts for the session user in a transaction', async () => {
      const user: AuthUser = {
        id: 'user',
        email: 'rosa@example.com',
        name: 'Rosa',
        emailVerified: true,
      };
      invitations.accept.mockResolvedValue({ patientId: 'patient' });

      await expect(service.acceptSignedIn(TOKEN, user)).resolves.toEqual({
        patientId: 'patient',
      });
      expect(invitations.accept).toHaveBeenCalledWith(
        TOKEN,
        { id: 'user', email: 'rosa@example.com' },
        TX,
      );
    });
  });
});
