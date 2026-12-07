import { Inject, Injectable } from '@nestjs/common';
import type { SignInMethod } from '@nutri/schemas';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../database/client';
import { DATABASE } from '../../database/database.tokens';
import {
  authAccounts,
  authTokens,
  sessions,
  users,
} from '../../database/schema';
import type { Transaction } from '../../database/transaction-runner';
import type { AuthTokenPurpose } from '../tokens/auth-tokens.repository';

const credentialsColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  emailVerifiedAt: users.emailVerifiedAt,
  passwordHash: users.passwordHash,
};

/** A user with their password hash. Never leaves the auth module. */
export interface CredentialsRow {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: Date | null;
  /** null for users who only sign in with Google. */
  passwordHash: string | null;
}

export interface PasswordReset {
  tokenHash: string;
  passwordHash: string;
  now: Date;
}

export interface NewUser {
  /** Must already be normalized (`normalizeEmail`). */
  email: string;
  name: string;
  passwordHash: string;
}

export interface NewVerifiedUser {
  /** Must already be normalized (`normalizeEmail`). */
  email: string;
  name: string;
  emailVerifiedAt: Date;
}

/** What a service needs to email a user. */
export interface UserRecipientRow {
  id: string;
  email: string;
  name: string;
}

const userRecipientColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
};

export interface EmailVerification {
  tokenHash: string;
  now: Date;
}

/** A user whose email was just verified. */
export type VerifiedUserRow = Omit<CredentialsRow, 'passwordHash'>;

// Users are not clinic-scoped: a user can belong to several clinics.
@Injectable()
export class CredentialsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * How the user can sign in: `password` when they have one, `google` when a
   * Google identity is linked. Empty for an unknown user.
   */
  async findSignInMethods(userId: string): Promise<SignInMethod[]> {
    const [row] = await this.db
      .select({
        hasPassword: sql<boolean>`${users.passwordHash} is not null`,
        googleAccountId: authAccounts.id,
      })
      .from(users)
      .leftJoin(
        authAccounts,
        and(
          eq(authAccounts.userId, users.id),
          eq(authAccounts.provider, 'google'),
        ),
      )
      .where(eq(users.id, userId))
      .limit(1);
    if (!row) {
      return [];
    }
    const methods: SignInMethod[] = [];
    if (row.hasPassword) {
      methods.push('password');
    }
    if (row.googleAccountId) {
      methods.push('google');
    }
    return methods;
  }

  /** `email` must already be normalized (`normalizeEmail`). */
  async findByEmail(email: string): Promise<CredentialsRow | undefined> {
    const [row] = await this.db
      .select(credentialsColumns)
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return row;
  }

  /**
   * Creates an unverified user. Returns `undefined`, changing nothing, when
   * the email already has an account; the unique constraint decides, so two
   * concurrent sign-ups cannot both succeed.
   */
  async createUnverified(
    user: NewUser,
    tx?: Transaction,
  ): Promise<UserRecipientRow | undefined> {
    const [created] = await (tx ?? this.db)
      .insert(users)
      .values(user)
      .onConflictDoNothing({ target: users.email })
      .returning(userRecipientColumns);
    return created;
  }

  /**
   * Like `findByEmail`, but holds the row until `tx` ends, so a decision based
   * on it (such as linking Google) cannot race a change to the same user.
   */
  async findByEmailForUpdate(
    email: string,
    tx: Transaction,
  ): Promise<CredentialsRow | undefined> {
    const [row] = await tx
      .select(credentialsColumns)
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
      .for('update');
    return row;
  }

  /** The user's id, stored email and name, or `undefined`. */
  async findRecipientById(
    userId: string,
    tx?: Transaction,
  ): Promise<UserRecipientRow | undefined> {
    const [row] = await (tx ?? this.db)
      .select(userRecipientColumns)
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row;
  }

  /** Holds the user's row until `tx` ends; serializes writes per user. */
  async lockUser(userId: string, tx: Transaction): Promise<void> {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
  }

  /**
   * Creates a user whose email is already verified, without a password. A
   * taken email fails on the unique constraint, rolling `tx` back: this is
   * only called after `findByEmailForUpdate` found nothing, so losing that
   * race is rare and never worth signing in as the winner.
   */
  async createVerified(
    user: NewVerifiedUser,
    tx: Transaction,
  ): Promise<{ id: string }> {
    const [created] = await tx
      .insert(users)
      .values(user)
      .returning({ id: users.id });
    return created;
  }

  /**
   * Takes an unverified account away from whoever registered it, who may not
   * own the email: removes the password, deletes every session and marks the
   * email verified.
   */
  async takeOverUnverified(
    userId: string,
    now: Date,
    tx: Transaction,
  ): Promise<void> {
    await tx
      .update(users)
      .set({ passwordHash: null, emailVerifiedAt: now })
      .where(eq(users.id, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.db
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, userId));
  }

  /**
   * In one transaction: consumes an unused, unexpired `password_reset`
   * token, stores the new hash, marks the email verified (the user proved
   * access to the inbox) and deletes every session of the user. Returns
   * `undefined`, changing nothing, when the token is not valid.
   */
  async resetPassword({
    tokenHash,
    passwordHash,
    now,
  }: PasswordReset): Promise<UserRecipientRow | undefined> {
    return this.db.transaction(async (tx) => {
      const userId = await this.consumeToken(
        tx,
        tokenHash,
        'password_reset',
        now,
      );
      if (!userId) {
        return undefined;
      }

      const [user] = await tx
        .update(users)
        .set({
          passwordHash,
          emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, ${now.toISOString()}::timestamptz)`,
        })
        .where(eq(users.id, userId))
        .returning(userRecipientColumns);
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      return user;
    });
  }

  /**
   * In one transaction: consumes an unused, unexpired `email_verification`
   * token and marks the email verified. Returns `undefined` when the token is
   * not valid or the email is already verified: a verification link signs the
   * user in, so a leftover one must not do it after, say, a password reset
   * ended every session.
   */
  async verifyEmail({
    tokenHash,
    now,
  }: EmailVerification): Promise<VerifiedUserRow | undefined> {
    return this.db.transaction(async (tx) => {
      const userId = await this.consumeToken(
        tx,
        tokenHash,
        'email_verification',
        now,
      );
      if (!userId) {
        return undefined;
      }

      const [user] = await tx
        .update(users)
        .set({ emailVerifiedAt: now })
        .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)))
        .returning({
          ...userRecipientColumns,
          emailVerifiedAt: users.emailVerifiedAt,
        });
      return user;
    });
  }

  /**
   * Marks an unused, unexpired token as used and returns its user. A single
   * conditional UPDATE, so two concurrent requests cannot both succeed.
   */
  private async consumeToken(
    tx: Transaction,
    tokenHash: string,
    purpose: AuthTokenPurpose,
    now: Date,
  ): Promise<string | undefined> {
    const [token] = await tx
      .update(authTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.purpose, purpose),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, now),
        ),
      )
      .returning({ userId: authTokens.userId });
    return token?.userId;
  }
}
