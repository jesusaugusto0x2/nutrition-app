import { Injectable, Logger } from '@nestjs/common';
import type {
  AcceptedPortalInvitation,
  AcceptPortalInvitationWithPassword,
  AuthUser,
  PortalInvitationLookup,
} from '@nutri/schemas';
import { TransactionRunner } from '../../database/transaction-runner';
import { MailService } from '../../mail/mail.service';
import { InvitationClosedError } from '../../modules/portal/portal-invitation-errors';
import { PortalInvitationsService } from '../../modules/portal/portal-invitations.service';
import { CredentialsRepository } from '../credentials/credentials.repository';
import { EmailVerificationService } from '../email-verification/email-verification.service';
import { compromisedPassword } from '../passwords/compromised-password';
import { isCompromisedPassword } from '../passwords/password-blocklist';
import { PasswordHasher } from '../passwords/password-hasher';

/**
 * Accepting a portal invitation (#132, docs/portal.md). It lives in the auth
 * module because it creates accounts and sessions; the invitation and the
 * grant belong to the portal module, whose `claim` / `complete` run inside
 * the transaction opened here.
 */
@Injectable()
export class PortalInvitationAcceptanceService {
  private readonly logger = new Logger(PortalInvitationAcceptanceService.name);

  constructor(
    private readonly invitations: PortalInvitationsService,
    private readonly credentials: CredentialsRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly emailVerification: EmailVerificationService,
    private readonly mail: MailService,
    private readonly transactions: TransactionRunner,
  ) {}

  lookup(token: string): Promise<PortalInvitationLookup> {
    return this.invitations.lookup(token);
  }

  /**
   * Checks what fails fast (a compromised password, a closed link: both
   * reveal nothing the public lookup does not), then starts
   * `acceptWithPassword` without waiting for it. The response is the same
   * whether or not the invited email already has an account, like sign-up.
   */
  async requestAcceptWithPassword(
    token: string,
    input: AcceptPortalInvitationWithPassword,
  ): Promise<void> {
    if (isCompromisedPassword(input.password)) {
      throw compromisedPassword();
    }
    const lookup = await this.invitations.lookup(token);
    if (lookup.state !== 'pending') {
      throw new InvitationClosedError(lookup.state);
    }
    this.acceptWithPassword(token, input).catch((error: unknown) => {
      const name = error instanceof Error ? error.name : typeof error;
      this.logger.error(`Could not accept a portal invitation (${name})`);
    });
  }

  /**
   * A new account for the invited email, with the grant, in one transaction.
   * The account starts unverified, exactly like a sign-up: holding the link
   * does not prove owning the inbox (the clinic may have sent it by
   * WhatsApp), so the user signs in only after the emailed verification. If
   * the email already has an account, nothing changes and its owner gets the
   * sign-up notice: they accept by signing in and opening the link again.
   */
  async acceptWithPassword(
    token: string,
    { name, password }: AcceptPortalInvitationWithPassword,
  ): Promise<void> {
    const passwordHash = await this.passwordHasher.hash(password);

    // Emails go out after the commit, never inside the transaction.
    const outcome = await this.transactions.run(async (tx) => {
      const invitation = await this.invitations.claim(token, tx);
      const created = await this.credentials.createUnverified(
        { email: invitation.invitedEmail, name, passwordHash },
        tx,
      );
      if (created) {
        await this.invitations.complete(invitation, created, tx);
      }
      return { created, email: invitation.invitedEmail };
    });

    if (outcome.created) {
      await this.emailVerification.sendLink(outcome.created);
    } else {
      await this.notifyExistingAccount(outcome.email);
    }
  }

  /**
   * For a signed-in user (D3): the session's email must be the invited one.
   * Adds the profile to the account; works for staff accounts too.
   */
  acceptSignedIn(
    token: string,
    user: AuthUser,
  ): Promise<AcceptedPortalInvitation> {
    return this.transactions.run((tx) =>
      this.invitations.accept(token, { id: user.id, email: user.email }, tx),
    );
  }

  /** Uses the stored name and email, never what the caller typed. */
  private async notifyExistingAccount(email: string): Promise<void> {
    const existing = await this.credentials.findByEmail(email);
    if (existing) {
      await this.mail.send('sign-up-attempt', existing.email, {
        name: existing.name,
      });
    }
  }
}
