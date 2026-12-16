import {
  type DynamicModule,
  type INestApplication,
  type LoggerService,
  Module,
} from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { apiErrorSchema } from '@nutri/schemas';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { APP_CONFIG } from '../config/app-config';
import type { Database, DatabaseConnection } from '../database/client';
import { DATABASE } from '../database/database.tokens';
import {
  authTokens,
  sessions as sessionsTable,
  users,
} from '../database/schema';
import { insertAuthToken, insertUser } from '../database/testing/fixtures';
import { createTestDatabase } from '../database/testing/test-database';
import { TransactionRunner } from '../database/transaction-runner';
import { mailMessages } from '../mail/mail-messages';
import { MAIL_TRANSPORT } from '../mail/mail-transport';
import { FakeMailTransport } from '../mail/testing/fake-mail-transport';
import { ClinicsService } from '../modules/clinics/clinics.service';
import { AuthModule } from './auth.module';
import { PASSWORD_HASH_OPTIONS } from './passwords/password-hash-options';
import { PasswordHasher } from './passwords/password-hasher';
import {
  FORGOT_PASSWORD_RATE_LIMITS,
  RESEND_VERIFICATION_RATE_LIMITS,
  RESET_PASSWORD_RATE_LIMITS,
  SIGN_IN_RATE_LIMITS,
  SIGN_UP_RATE_LIMITS,
  VERIFY_EMAIL_RATE_LIMITS,
} from './rate-limit/rate-limit';
import { PRODUCTION_SESSION_COOKIE } from './sessions/session-cookie';
import {
  SESSION_ABSOLUTE_LIFETIME_MS,
  SESSION_SHORT_LIFETIME_MS,
  SessionsService,
} from './sessions/sessions.service';
import { hashOpaqueToken } from './tokens/opaque-token';

const PASSWORD = 'correct horse battery staple';
const VERIFIED_AT = new Date('2026-01-01T00:00:00.000Z');

/** Keeps every log line so tests can assert what was (not) logged. */
class RecordingLogger implements LoggerService {
  readonly lines: string[] = [];
  log = (...args: unknown[]) => this.record(args);
  error = (...args: unknown[]) => this.record(args);
  warn = (...args: unknown[]) => this.record(args);
  debug = (...args: unknown[]) => this.record(args);
  verbose = (...args: unknown[]) => this.record(args);
  private record(args: unknown[]): void {
    this.lines.push(args.map((arg) => String(arg)).join(' '));
  }
}

/** What DatabaseModule and ConfigModule provide globally in the app. Mutable:
 * tests flip `EMAIL_AUTH_ENABLED` to exercise the guard. */
const appConfig = {
  NODE_ENV: 'production',
  APP_ORIGIN: 'https://app.example.com',
  MAIL_FROM: 'Mi consulta <no-reply@example.com>',
  CLIENT_IP_SOURCE: 'x-real-ip',
  EMAIL_AUTH_ENABLED: true,
};

@Module({})
class TestInfrastructureModule {
  static forDatabase(db: Database): DynamicModule {
    return {
      module: TestInfrastructureModule,
      global: true,
      providers: [
        { provide: DATABASE, useValue: db },
        TransactionRunner,
        { provide: APP_CONFIG, useValue: appConfig },
      ],
      exports: [DATABASE, TransactionRunner, APP_CONFIG],
    };
  }
}

/** The raw token from a `Set-Cookie` header of the session cookie. */
function sessionTokenFrom(response: Response): string {
  const header = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith(`${PRODUCTION_SESSION_COOKIE}=`));
  if (!header) {
    throw new Error('No session cookie was set');
  }
  return header.slice(PRODUCTION_SESSION_COOKIE.length + 1).split(';')[0];
}

describe('AuthController', () => {
  let connection: DatabaseConnection;
  let app: INestApplication;
  let baseUrl: string;
  let logger: RecordingLogger;
  let sessions: SessionsService;
  let clinics: ClinicsService;
  let passwordHash: string;
  let mail: FakeMailTransport;

  beforeAll(async () => {
    connection = await createTestDatabase();
    const moduleRef = await Test.createTestingModule({
      imports: [
        TestInfrastructureModule.forDatabase(connection.db),
        AuthModule,
      ],
      // The same global pipeline as AppModule.
      providers: [
        { provide: APP_PIPE, useClass: ZodValidationPipe },
        { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(MAIL_TRANSPORT)
      .useValue((mail = new FakeMailTransport()))
      .compile();

    logger = new RecordingLogger();
    app = moduleRef.createNestApplication({ logger });
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    sessions = moduleRef.get(SessionsService);
    clinics = moduleRef.get(ClinicsService, { strict: false });
    passwordHash = await moduleRef.get(PasswordHasher).hash(PASSWORD);
  });

  afterAll(async () => {
    await app.close();
    await connection.close();
  });

  // A new client IP per request unless a test picks one, so tests do not
  // share a per-IP rate-limit counter.
  let lastIp = 0;
  function nextIp(): string {
    lastIp += 1;
    return `10.${(lastIp >> 16) & 255}.${(lastIp >> 8) & 255}.${lastIp & 255}`;
  }

  function post(
    path: string,
    body?: unknown,
    cookie?: string,
    ip: string = nextIp(),
  ) {
    return fetch(`${baseUrl}/api/auth/${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Test agent',
        'x-real-ip': ip,
        ...(cookie && { cookie: `${PRODUCTION_SESSION_COOKIE}=${cookie}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  function signIn(
    email: string,
    password: string,
    cookie?: string,
    ip?: string,
  ) {
    return post('sign-in', { email, password }, cookie, ip);
  }

  /** Sends `count` sign-ins one after another; returns their statuses. */
  async function signInTimes(
    count: number,
    attempt: (index: number) => Promise<Response>,
  ): Promise<number[]> {
    const statuses: number[] = [];
    for (let index = 0; index < count; index++) {
      statuses.push((await attempt(index)).status);
    }
    return statuses;
  }

  /** The error body without its timestamp, which differs per response. */
  async function errorBody(response: Response) {
    return apiErrorSchema
      .omit({ timestamp: true })
      .parse(await response.json());
  }

  describe('POST /api/auth/sign-in', () => {
    it('sets the session cookie and returns the user for correct credentials', async () => {
      const user = await insertUser(connection.db, {
        email: 'ana@example.com',
        name: 'Ana',
        passwordHash,
        emailVerifiedAt: VERIFIED_AT,
      });

      const response = await signIn(' Ana@Example.com ', PASSWORD);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        id: user.id,
        email: 'ana@example.com',
        name: 'Ana',
        emailVerified: true,
      });
      const [cookie] = response.headers.getSetCookie();
      expect(cookie).toMatch(
        new RegExp(
          `^${PRODUCTION_SESSION_COOKIE}=[A-Za-z0-9_-]{43}; Path=/; Expires=[^;]+ GMT; HttpOnly; Secure; SameSite=Lax$`,
        ),
      );
      const session = await sessions.validate(sessionTokenFrom(response));
      expect(session?.user.id).toBe(user.id);
    });

    it('returns identical 401 bodies for a wrong password, an unknown email and a Google-only user', async () => {
      await insertUser(connection.db, {
        email: 'wrong@example.com',
        passwordHash,
      });
      await insertUser(connection.db, { email: 'google@example.com' });

      const responses = await Promise.all([
        signIn('wrong@example.com', 'not the password'),
        signIn('nobody@example.com', PASSWORD),
        signIn('google@example.com', PASSWORD),
      ]);

      expect(responses.map((response) => response.status)).toEqual([
        401, 401, 401,
      ]);
      const [wrongPassword, unknownEmail, googleOnly] = await Promise.all(
        responses.map(errorBody),
      );
      expect(wrongPassword).toEqual({
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
        signInAttempts: { remaining: 4, pauseSeconds: 900 },
        path: '/api/auth/sign-in',
      });
      expect(unknownEmail).toEqual(wrongPassword);
      expect(googleOnly).toEqual(wrongPassword);
      for (const response of responses) {
        expect(response.headers.getSetCookie()).toEqual([]);
      }
    });

    it.each([
      ['checked', { keepSession: true }, SESSION_ABSOLUTE_LIFETIME_MS],
      ['missing', {}, SESSION_ABSOLUTE_LIFETIME_MS],
      ['unchecked', { keepSession: false }, SESSION_SHORT_LIFETIME_MS],
    ])(
      'limits the session and its cookie with keepSession %s',
      async (name, body, lifetime) => {
        const email = `keep-${name}@example.com`;
        await insertUser(connection.db, {
          email,
          passwordHash,
          emailVerifiedAt: VERIFIED_AT,
        });

        const response = await post('sign-in', {
          email,
          password: PASSWORD,
          ...body,
        });

        expect(response.status).toBe(200);
        const [row] = await connection.db
          .select()
          .from(sessionsTable)
          .where(
            eq(
              sessionsTable.tokenHash,
              hashOpaqueToken(sessionTokenFrom(response)),
            ),
          );
        expect(row.expiresAt.getTime() - row.lastUsedAt.getTime()).toBe(
          lifetime,
        );
        const [cookie] = response.headers.getSetCookie();
        if (lifetime === SESSION_SHORT_LIFETIME_MS) {
          expect(cookie).not.toMatch(/Expires|Max-Age/i);
        } else {
          expect(cookie).toContain(`Expires=${row.expiresAt.toUTCString()}`);
        }
      },
    );

    it('rejects a malformed body with a validation error before hashing', async () => {
      const tooLong = 'a'.repeat(257);

      const responses = await Promise.all([
        signIn('ana@example.com', tooLong),
        post('sign-in', { email: 'ana@example.com' }),
        post('sign-in', { email: 'not-an-email', password: PASSWORD }),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(400);
        const body = await response.text();
        expect(JSON.parse(body)).toMatchObject({ code: 'VALIDATION_ERROR' });
        expect(body).not.toContain(tooLong);
      }
    });

    it('replaces the session of the incoming cookie with a new one', async () => {
      await insertUser(connection.db, {
        email: 'fixation@example.com',
        passwordHash,
        emailVerifiedAt: VERIFIED_AT,
      });
      const first = sessionTokenFrom(
        await signIn('fixation@example.com', PASSWORD),
      );

      const response = await signIn('fixation@example.com', PASSWORD, first);

      const second = sessionTokenFrom(response);
      expect(second).not.toBe(first);
      await expect(sessions.validate(first)).resolves.toBeNull();
      await expect(sessions.validate(second)).resolves.not.toBeNull();
    });

    it('rehashes a password stored with outdated parameters', async () => {
      const outdated = await argon2.hash(PASSWORD, {
        ...PASSWORD_HASH_OPTIONS,
        timeCost: 1,
      });
      const user = await insertUser(connection.db, {
        email: 'rehash@example.com',
        passwordHash: outdated,
        emailVerifiedAt: VERIFIED_AT,
      });

      const response = await signIn('rehash@example.com', PASSWORD);

      expect(response.status).toBe(200);
      const [row] = await connection.db
        .select({ passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, user.id));
      expect(row.passwordHash).not.toBe(outdated);
      expect(row.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,p=1,t=2\$/);
      await expect(
        argon2.verify(row.passwordHash ?? '', PASSWORD),
      ).resolves.toBe(true);
    });

    describe('rate limiting', () => {
      const { ip, email } = SIGN_IN_RATE_LIMITS;

      afterEach(() => {
        vi.useRealTimers();
      });

      it('answers 429 TOO_MANY_REQUESTS with Retry-After once an email exceeds its limit', async () => {
        await insertUser(connection.db, {
          email: 'limited@example.com',
          passwordHash,
        });

        const statuses = await signInTimes(email.limit, () =>
          signIn('limited@example.com', 'not the password'),
        );
        const response = await signIn('limited@example.com', PASSWORD);

        expect(statuses).toEqual(new Array(email.limit).fill(401));
        expect(response.status).toBe(429);
        await expect(errorBody(response)).resolves.toEqual({
          statusCode: 429,
          code: 'TOO_MANY_REQUESTS',
          message: 'Too many requests',
          path: '/api/auth/sign-in',
        });
        const retryAfter = Number(response.headers.get('retry-after'));
        expect(retryAfter).toBeGreaterThan(0);
        expect(retryAfter).toBeLessThanOrEqual(email.ttl / 1000);
        expect(response.headers.getSetCookie()).toEqual([]);
      });

      it('counts the attempts left identically with and without an account', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        await insertUser(connection.db, {
          email: 'count-wrong@example.com',
          passwordHash,
        });
        await insertUser(connection.db, { email: 'count-google@example.com' });

        const bodiesFor = async (target: string) => {
          const bodies: Awaited<ReturnType<typeof errorBody>>[] = [];
          for (let index = 0; index < email.limit; index++) {
            bodies.push(
              await errorBody(await signIn(target, 'not the password')),
            );
          }
          return bodies;
        };
        const wrong = await bodiesFor('count-wrong@example.com');
        const unknown = await bodiesFor('count-nobody@example.com');
        const google = await bodiesFor('count-google@example.com');

        expect(wrong.map((body) => body.signInAttempts)).toEqual(
          [4, 3, 2, 1, 0].map((remaining) => ({
            remaining,
            pauseSeconds: 900,
          })),
        );
        expect(unknown).toEqual(wrong);
        expect(google).toEqual(wrong);
      });

      it('starts the pause with the last failed attempt, so the wait it reports is true', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        const target = 'pause@example.com';
        await insertUser(connection.db, {
          email: target,
          passwordHash,
          emailVerifiedAt: VERIFIED_AT,
        });
        await signInTimes(email.limit - 1, () => signIn(target, 'wrong'));
        // The earlier attempts are ten minutes old when the last one fails.
        vi.setSystemTime(Date.now() + 10 * 60_000);
        const last = await errorBody(await signIn(target, 'wrong'));
        const start = Date.now();

        vi.setSystemTime(start + 899_000);
        const early = await signIn(target, PASSWORD);
        vi.setSystemTime(start + 900_000);
        const onTime = await signIn(target, PASSWORD);

        expect(last.signInAttempts).toEqual({
          remaining: 0,
          pauseSeconds: 900,
        });
        expect(early.status).toBe(429);
        expect(early.headers.get('retry-after')).toBe('1');
        expect(onTime.status).toBe(200);
      });

      it('does not pause after a correct password on the last attempt', async () => {
        const target = 'last-right@example.com';
        await insertUser(connection.db, {
          email: target,
          passwordHash,
          emailVerifiedAt: VERIFIED_AT,
        });
        await signInTimes(email.limit - 1, () => signIn(target, 'wrong'));

        expect((await signIn(target, PASSWORD)).status).toBe(200);
      });

      it('reports the IP counter when it is the closest to its limit', async () => {
        const clientIp = nextIp();
        await signInTimes(ip.limit - 2, (index) =>
          signIn(`ip-left-${index}@example.com`, 'wrong', undefined, clientIp),
        );

        const body = await errorBody(
          await signIn('ip-left@example.com', 'wrong', undefined, clientIp),
        );

        expect(body.signInAttempts?.remaining).toBe(1);
      });

      it('limits an email even when every attempt comes from a different IP', async () => {
        const statuses = await signInTimes(email.limit + 1, () =>
          // A new IP per request (the default).
          signIn('spread@example.com', PASSWORD),
        );

        expect(statuses.at(-1)).toBe(429);
        expect(statuses.slice(0, -1)).not.toContain(429);
      });

      it('shares one email counter between differently typed forms of the email', async () => {
        const forms = [
          'Case@Example.com',
          ' case@example.com',
          'CASE@EXAMPLE.COM ',
        ];

        const statuses = await signInTimes(email.limit + 1, (index) =>
          signIn(forms[index % forms.length], PASSWORD),
        );

        expect(statuses.at(-1)).toBe(429);
      });

      it('limits an IP that tries many different emails', async () => {
        const statuses = await signInTimes(ip.limit + 1, (index) =>
          signIn(
            `spray-${index}@example.com`,
            PASSWORD,
            undefined,
            '192.0.2.1',
          ),
        );

        expect(statuses.slice(0, -1)).not.toContain(429);
        expect(statuses.at(-1)).toBe(429);
        // Another IP is not affected.
        const other = await signIn(
          'spray-other@example.com',
          PASSWORD,
          undefined,
          '192.0.2.2',
        );
        expect(other.status).toBe(401);
      });

      it('shares one counter between IPv6 addresses of the same /64', async () => {
        const statuses = await signInTimes(ip.limit + 1, (index) =>
          signIn(
            `v6-${index}@example.com`,
            PASSWORD,
            undefined,
            `2001:db8:1:2:${index.toString(16)}::${(index + 1).toString(16)}`,
          ),
        );
        const otherPrefix = await signIn(
          'v6-other@example.com',
          PASSWORD,
          undefined,
          '2001:db8:1:3::1',
        );

        expect(statuses.at(-1)).toBe(429);
        expect(otherPrefix.status).toBe(401);
      });

      it('lets the email sign in again after the window', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        await insertUser(connection.db, {
          email: 'window@example.com',
          passwordHash,
          emailVerifiedAt: VERIFIED_AT,
        });
        await signInTimes(email.limit, () =>
          signIn('window@example.com', 'not the password'),
        );
        const blocked = await signIn('window@example.com', PASSWORD);

        vi.setSystemTime(Date.now() + email.ttl + 1000);
        const response = await signIn('window@example.com', PASSWORD);

        expect(blocked.status).toBe(429);
        expect(response.status).toBe(200);
      });
    });
  });

  describe('POST /api/auth/sign-out', () => {
    it('revokes the session, clears the cookie and rejects the old cookie afterwards', async () => {
      await insertUser(connection.db, {
        email: 'signout@example.com',
        passwordHash,
        emailVerifiedAt: VERIFIED_AT,
      });
      const token = sessionTokenFrom(
        await signIn('signout@example.com', PASSWORD),
      );

      const response = await post('sign-out', undefined, token);

      expect(response.status).toBe(204);
      expect(response.headers.getSetCookie()).toEqual([
        `${PRODUCTION_SESSION_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax`,
      ]);
      await expect(sessions.validate(token)).resolves.toBeNull();
    });

    it('answers 204 without a session cookie', async () => {
      const response = await post('sign-out');

      expect(response.status).toBe(204);
    });
  });

  describe('POST /api/auth/sign-up', () => {
    function signUp(email: string, ip?: string) {
      return post(
        'sign-up',
        {
          name: 'Ana Torres',
          email,
          password: PASSWORD,
          clinicName: 'Consultorio Ana',
        },
        undefined,
        ip,
      );
    }

    function emailsTo(to: string) {
      return mail.sent.filter((message) => message.to === to);
    }

    it('answers identically for a new and an existing email and sends the right email to each', async () => {
      await insertUser(connection.db, {
        email: 'taken@example.com',
        name: 'Stored name',
        passwordHash,
      });

      const [created, existing] = await Promise.all([
        signUp('new-account@example.com'),
        signUp('taken@example.com'),
      ]);

      expect(created.status).toBe(202);
      expect(existing.status).toBe(created.status);
      await expect(created.text()).resolves.toBe('');
      await expect(existing.text()).resolves.toBe('');
      expect(existing.headers.get('content-type')).toBe(
        created.headers.get('content-type'),
      );
      await vi.waitFor(() => {
        expect(emailsTo('new-account@example.com')).toHaveLength(1);
        expect(emailsTo('taken@example.com')).toHaveLength(1);
      });
      const [verification] = emailsTo('new-account@example.com');
      const [notice] = emailsTo('taken@example.com');
      expect(verification.subject).toBe(mailMessages.emailVerification.subject);
      expect(verification.text).toMatch(
        /https:\/\/app\.example\.com\/verify-email\?token=[A-Za-z0-9_-]{43}/,
      );
      expect(notice.subject).toBe(mailMessages.signUpAttempt.subject);
      expect(notice.text).toContain('Hola, Stored name:');
      expect(notice.text).not.toContain('token=');
    });

    it('creates an unverified owner of a new clinic and does not sign them in', async () => {
      const response = await signUp(' Owner.New@Example.com ');

      await vi.waitFor(() =>
        expect(emailsTo('owner.new@example.com')).toHaveLength(1),
      );
      expect(response.headers.getSetCookie()).toEqual([]);
      const [user] = await connection.db
        .select()
        .from(users)
        .where(eq(users.email, 'owner.new@example.com'));
      expect(user.emailVerifiedAt).toBeNull();
      await expect(
        clinics.listMembershipsForUser(user.id),
      ).resolves.toMatchObject([
        { clinicName: 'Consultorio Ana', role: 'owner' },
      ]);
      await expect(
        connection.db
          .select({ purpose: authTokens.purpose })
          .from(authTokens)
          .where(eq(authTokens.userId, user.id)),
      ).resolves.toEqual([{ purpose: 'email_verification' }]);
    });

    it('rejects a password shorter than 15 characters and creates nothing', async () => {
      const response = await post('sign-up', {
        name: 'Ana Torres',
        email: 'short-password@example.com',
        password: 'only 14 chars!',
        clinicName: 'Consultorio Ana',
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
      await expect(
        connection.db
          .select()
          .from(users)
          .where(eq(users.email, 'short-password@example.com')),
      ).resolves.toEqual([]);
    });

    it('limits sign-ups per IP', async () => {
      const statuses: number[] = [];
      for (let index = 0; index <= SIGN_UP_RATE_LIMITS.ip.limit; index++) {
        const response = await signUp(
          `ip-limit-${index}@example.com`,
          '192.0.2.60',
        );
        statuses.push(response.status);
      }

      expect(statuses.slice(0, -1)).toEqual(
        new Array(SIGN_UP_RATE_LIMITS.ip.limit).fill(202),
      );
      expect(statuses.at(-1)).toBe(429);
    });

    it('limits sign-ups per email, whatever IP they come from', async () => {
      const statuses: number[] = [];
      for (let index = 0; index <= SIGN_UP_RATE_LIMITS.email.limit; index++) {
        // A new IP per request (the default).
        statuses.push((await signUp('flooded-sign-up@example.com')).status);
      }

      expect(statuses.slice(0, -1)).toEqual(
        new Array(SIGN_UP_RATE_LIMITS.email.limit).fill(202),
      );
      expect(statuses.at(-1)).toBe(429);
    });

    it('never puts the password, the token or the email in a response or a log', async () => {
      const body = await (await signUp('sign-up-leak@example.com')).text();
      await vi.waitFor(() =>
        expect(emailsTo('sign-up-leak@example.com')).toHaveLength(1),
      );
      const token = emailsTo('sign-up-leak@example.com')[0].text.match(
        /token=([A-Za-z0-9_-]{43})/,
      )?.[1];

      const output = [body, ...logger.lines].join('\n');
      expect(token).toBeDefined();
      expect(output).not.toContain(token);
      expect(output).not.toContain(PASSWORD);
      expect(output).not.toContain('sign-up-leak@example.com');
    });
  });

  describe('password reset', () => {
    const NEW_PASSWORD = 'a brand new passphrase';

    function emailsTo(to: string) {
      return mail.sent.filter((message) => message.to === to);
    }

    /** The token of the reset link emailed to `to`, once it arrives. */
    async function resetTokenSentTo(to: string): Promise<string> {
      return vi.waitFor(() => {
        const link = emailsTo(to)
          .map((message) =>
            message.text.match(
              /https:\/\/app\.example\.com\/reset-password\?token=([A-Za-z0-9_-]{43})/,
            ),
          )
          .filter((match) => match !== null)
          .pop();
        if (!link) {
          throw new Error(`No reset link was sent to ${to}`);
        }
        return link[1];
      });
    }

    function resetPassword(token: string, password = NEW_PASSWORD) {
      return post('reset-password', { token, password });
    }

    it('answers identically for an existing and an unknown email and emails only the existing one', async () => {
      await insertUser(connection.db, {
        email: 'forgot@example.com',
        passwordHash,
      });

      const [existing, unknown] = await Promise.all([
        post('forgot-password', { email: ' Forgot@Example.com ' }),
        post('forgot-password', { email: 'nobody-forgot@example.com' }),
      ]);

      expect(existing.status).toBe(202);
      expect(unknown.status).toBe(202);
      await expect(existing.text()).resolves.toBe('');
      await expect(unknown.text()).resolves.toBe('');
      expect(existing.headers.get('content-type')).toBe(
        unknown.headers.get('content-type'),
      );
      const token = await resetTokenSentTo('forgot@example.com');
      expect(emailsTo('nobody-forgot@example.com')).toEqual([]);
      const [row] = await connection.db
        .select({ tokenHash: authTokens.tokenHash })
        .from(authTokens)
        .where(eq(authTokens.tokenHash, hashOpaqueToken(token)));
      expect(row).toBeDefined();
      await expect(
        connection.db
          .select()
          .from(authTokens)
          .where(eq(authTokens.tokenHash, token)),
      ).resolves.toEqual([]);
    });

    it('resets the password, verifies the email, ends earlier sessions and notifies the user', async () => {
      const user = await insertUser(connection.db, {
        email: 'reset-flow@example.com',
        passwordHash,
      });
      const { token: before } = await sessions.create(user.id, 'Test agent');
      await post('forgot-password', { email: 'reset-flow@example.com' });
      const token = await resetTokenSentTo('reset-flow@example.com');

      const response = await resetPassword(token);

      expect(response.status).toBe(204);
      await expect(sessions.validate(before)).resolves.toBeNull();
      expect((await signIn('reset-flow@example.com', PASSWORD)).status).toBe(
        401,
      );
      const signedIn = await signIn('reset-flow@example.com', NEW_PASSWORD);
      expect(signedIn.status).toBe(200);
      await expect(signedIn.json()).resolves.toMatchObject({
        id: user.id,
        emailVerified: true,
      });
      expect(
        emailsTo('reset-flow@example.com').map((message) => message.subject),
      ).toEqual(['Restablece tu contraseña', 'Tu contraseña cambió']);
    });

    it('does not sign the user in and clears the caller cookie', async () => {
      await insertUser(connection.db, {
        email: 'no-sign-in@example.com',
        passwordHash,
      });
      await post('forgot-password', { email: 'no-sign-in@example.com' });

      const response = await resetPassword(
        await resetTokenSentTo('no-sign-in@example.com'),
      );

      expect(response.headers.getSetCookie()).toEqual([
        `${PRODUCTION_SESSION_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax`,
      ]);
    });

    it('lets a Google-only user set a password', async () => {
      await insertUser(connection.db, { email: 'google-reset@example.com' });
      await post('forgot-password', { email: 'google-reset@example.com' });

      await resetPassword(await resetTokenSentTo('google-reset@example.com'));

      expect(
        (await signIn('google-reset@example.com', NEW_PASSWORD)).status,
      ).toBe(200);
    });

    it('only accepts the latest link', async () => {
      await insertUser(connection.db, {
        email: 'two-links@example.com',
        passwordHash,
      });
      await post('forgot-password', { email: 'two-links@example.com' });
      const first = await resetTokenSentTo('two-links@example.com');
      await post('forgot-password', { email: 'two-links@example.com' });
      await vi.waitFor(() =>
        expect(emailsTo('two-links@example.com')).toHaveLength(2),
      );
      const second = await resetTokenSentTo('two-links@example.com');

      expect((await resetPassword(first)).status).toBe(400);
      expect((await resetPassword(second)).status).toBe(204);
    });

    it('returns the same 400 for an expired, a used, an unknown and a malformed token', async () => {
      const user = await insertUser(connection.db, {
        email: 'bad-tokens@example.com',
        passwordHash,
      });
      const expired = 'E'.repeat(43);
      await insertAuthToken(connection.db, user.id, {
        tokenHash: hashOpaqueToken(expired),
        expiresAt: new Date(Date.now() - 1000),
      });
      await post('forgot-password', { email: 'bad-tokens@example.com' });
      const used = await resetTokenSentTo('bad-tokens@example.com');
      expect((await resetPassword(used)).status).toBe(204);

      const responses = await Promise.all(
        [expired, used, 'U'.repeat(43), 'not-a-token'].map((token) =>
          resetPassword(token, 'another long passphrase'),
        ),
      );

      const bodies = await Promise.all(responses.map(errorBody));
      for (const [index, response] of responses.entries()) {
        expect(response.status).toBe(400);
        expect(bodies[index]).toEqual({
          statusCode: 400,
          code: 'INVALID_TOKEN',
          message: 'The link is invalid or has expired',
          path: '/api/auth/reset-password',
        });
      }
      expect(
        (await signIn('bad-tokens@example.com', NEW_PASSWORD)).status,
      ).toBe(200);
    });

    it('rejects a password shorter than 15 characters', async () => {
      const response = await resetPassword('A'.repeat(43), 'only 14 chars!');

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('never puts a reset token or the new password in a response or a log', async () => {
      await insertUser(connection.db, {
        email: 'reset-leak@example.com',
        passwordHash,
      });
      const bodies = [
        await (
          await post('forgot-password', { email: 'reset-leak@example.com' })
        ).text(),
      ];
      const token = await resetTokenSentTo('reset-leak@example.com');
      bodies.push(await (await resetPassword(token)).text());
      bodies.push(await (await resetPassword(token)).text());

      const output = [...bodies, ...logger.lines].join('\n');
      expect(output).not.toContain(token);
      expect(output).not.toContain(NEW_PASSWORD);
      expect(output).not.toContain('reset-leak@example.com');
    });

    it('limits reset requests per email, whatever IP they come from', async () => {
      const { email } = FORGOT_PASSWORD_RATE_LIMITS;

      const statuses: number[] = [];
      for (let index = 0; index <= email.limit; index++) {
        // A new IP per request (the default).
        const response = await post('forgot-password', {
          email: 'flooded@example.com',
        });
        statuses.push(response.status);
      }

      expect(statuses.slice(0, -1)).toEqual(new Array(email.limit).fill(202));
      expect(statuses.at(-1)).toBe(429);
    });

    it('limits reset attempts per IP', async () => {
      const { ip } = RESET_PASSWORD_RATE_LIMITS;

      const statuses: number[] = [];
      for (let index = 0; index <= ip.limit; index++) {
        const response = await post(
          'reset-password',
          { token: 'A'.repeat(43), password: NEW_PASSWORD },
          undefined,
          '192.0.2.50',
        );
        statuses.push(response.status);
      }

      expect(statuses.slice(0, -1)).not.toContain(429);
      expect(statuses.at(-1)).toBe(429);
    });
  });

  describe('email verification', () => {
    function emailsTo(to: string) {
      return mail.sent.filter((message) => message.to === to);
    }

    /** The token of link number `count` emailed to `to`, once it arrives. */
    async function verificationTokenSentTo(
      to: string,
      count = 1,
    ): Promise<string> {
      return vi.waitFor(() => {
        const links = emailsTo(to)
          .map((message) =>
            message.text.match(
              /https:\/\/app\.example\.com\/verify-email\?token=([A-Za-z0-9_-]{43})/,
            ),
          )
          .filter((match) => match !== null);
        if (links.length < count) {
          throw new Error(`Link ${count} was not sent to ${to}`);
        }
        return links[count - 1][1];
      });
    }

    function verifyEmail(token: string, cookie?: string) {
      return post('verify-email', { token }, cookie);
    }

    function resend(email: string, ip?: string) {
      return post('resend-verification', { email }, undefined, ip);
    }

    function usedAtOf(token: string) {
      return connection.db
        .select({ usedAt: authTokens.usedAt })
        .from(authTokens)
        .where(eq(authTokens.tokenHash, hashOpaqueToken(token)))
        .then(([row]) => row.usedAt);
    }

    /** An unverified user with a link in their inbox. */
    async function unverifiedUserWithLink(email: string) {
      const user = await insertUser(connection.db, { email, passwordHash });
      await resend(email);
      return { user, token: await verificationTokenSentTo(email) };
    }

    it('takes a new account from sign-up to a session through the emailed link', async () => {
      await post('sign-up', {
        name: 'Ana Torres',
        email: 'full-flow@example.com',
        password: PASSWORD,
        clinicName: 'Consultorio Ana',
      });
      const token = await verificationTokenSentTo('full-flow@example.com');
      const blocked = await signIn('full-flow@example.com', PASSWORD);

      const response = await verifyEmail(token);

      expect(blocked.status).toBe(403);
      expect(blocked.headers.getSetCookie()).toEqual([]);
      await expect(errorBody(blocked)).resolves.toEqual({
        statusCode: 403,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'The email is not verified',
        path: '/api/auth/sign-in',
      });
      expect(response.status).toBe(200);
      const user = await response.json();
      expect(user).toEqual({
        id: expect.any(String),
        email: 'full-flow@example.com',
        name: 'Ana Torres',
        emailVerified: true,
      });
      const session = await sessions.validate(sessionTokenFrom(response));
      expect(session?.user).toEqual(user);
      expect((await signIn('full-flow@example.com', PASSWORD)).status).toBe(
        200,
      );
    });

    it('answers a wrong password on an unverified account like any other', async () => {
      await insertUser(connection.db, {
        email: 'unverified-wrong@example.com',
        passwordHash,
      });

      const response = await signIn(
        'unverified-wrong@example.com',
        'not the password',
      );

      expect(response.status).toBe(401);
      await expect(errorBody(response)).resolves.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });

    it('replaces the session of the incoming cookie', async () => {
      const { user, token } = await unverifiedUserWithLink(
        'verify-fixation@example.com',
      );
      const { token: before } = await sessions.create(user.id, 'Test agent');

      const response = await verifyEmail(token, before);

      const after = sessionTokenFrom(response);
      expect(after).not.toBe(before);
      await expect(sessions.validate(before)).resolves.toBeNull();
      await expect(sessions.validate(after)).resolves.not.toBeNull();
    });

    it('stores only the hash of the token', async () => {
      const { user, token } = await unverifiedUserWithLink(
        'verify-hash@example.com',
      );

      const rows = await connection.db
        .select({ tokenHash: authTokens.tokenHash })
        .from(authTokens)
        .where(eq(authTokens.userId, user.id));

      expect(rows).toEqual([{ tokenHash: hashOpaqueToken(token) }]);
    });

    it('is not consumed by a GET of the link, as a preview would send', async () => {
      const { token } = await unverifiedUserWithLink(
        'verify-preview@example.com',
      );

      const previews = await Promise.all(
        [
          `${baseUrl}/verify-email?token=${token}`,
          `${baseUrl}/api/auth/verify-email?token=${token}`,
        ].map((url) => fetch(url)),
      );

      for (const preview of previews) {
        expect(preview.headers.getSetCookie()).toEqual([]);
      }
      await expect(usedAtOf(token)).resolves.toBeNull();
      expect((await verifyEmail(token)).status).toBe(200);
    });

    it('returns the same 400 for an expired, a used, an unknown and a malformed token', async () => {
      const user = await insertUser(connection.db, {
        email: 'verify-expired@example.com',
        passwordHash,
      });
      const expired = 'V'.repeat(43);
      await insertAuthToken(connection.db, user.id, {
        purpose: 'email_verification',
        tokenHash: hashOpaqueToken(expired),
        expiresAt: new Date(Date.now() - 1000),
      });
      const { token: used } = await unverifiedUserWithLink(
        'verify-used@example.com',
      );
      expect((await verifyEmail(used)).status).toBe(200);

      const responses = await Promise.all(
        [expired, used, 'W'.repeat(43), 'not-a-token'].map((token) =>
          verifyEmail(token),
        ),
      );

      const bodies = await Promise.all(responses.map(errorBody));
      for (const [index, response] of responses.entries()) {
        expect(response.status).toBe(400);
        expect(response.headers.getSetCookie()).toEqual([]);
        expect(bodies[index]).toEqual({
          statusCode: 400,
          code: 'INVALID_TOKEN',
          message: 'The link is invalid or has expired',
          path: '/api/auth/verify-email',
        });
      }
    });

    it('does not sign anyone in with a link left over from before a password reset', async () => {
      const { token } = await unverifiedUserWithLink(
        'verify-after-reset@example.com',
      );
      await post('forgot-password', {
        email: 'verify-after-reset@example.com',
      });
      const resetToken = await vi.waitFor(() => {
        const match = emailsTo('verify-after-reset@example.com')
          .map((message) => message.text.match(/reset-password\?token=(\S+)/))
          .find((found) => found !== null);
        if (!match) {
          throw new Error('The reset link was not sent');
        }
        return match[1];
      });
      await post('reset-password', {
        token: resetToken,
        password: 'a brand new passphrase',
      });

      const response = await verifyEmail(token);

      expect(response.status).toBe(400);
      expect(response.headers.getSetCookie()).toEqual([]);
    });

    it('answers identically for unverified, verified and unknown emails and emails only the first', async () => {
      await insertUser(connection.db, {
        email: 'resend-unverified@example.com',
        passwordHash,
      });
      await insertUser(connection.db, {
        email: 'resend-verified@example.com',
        passwordHash,
        emailVerifiedAt: VERIFIED_AT,
      });

      const responses = await Promise.all([
        resend(' Resend-Unverified@Example.com '),
        resend('resend-verified@example.com'),
        resend('resend-nobody@example.com'),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(202);
        await expect(response.text()).resolves.toBe('');
        expect(response.headers.get('content-type')).toBe(
          responses[0].headers.get('content-type'),
        );
      }
      await verificationTokenSentTo('resend-unverified@example.com');
      expect(emailsTo('resend-verified@example.com')).toEqual([]);
      expect(emailsTo('resend-nobody@example.com')).toEqual([]);
    });

    it('invalidates the older link when resending', async () => {
      const email = 'resend-twice@example.com';
      const { token: first } = await unverifiedUserWithLink(email);

      await resend(email);
      const second = await verificationTokenSentTo(email, 2);

      expect(second).not.toBe(first);
      expect((await verifyEmail(first)).status).toBe(400);
      expect((await verifyEmail(second)).status).toBe(200);
    });

    it('never puts a token or the email in a response or a log', async () => {
      const email = 'verify-leak@example.com';
      const { token } = await unverifiedUserWithLink(email);
      const bodies = [
        await (await resend(email)).text(),
        await (await verifyEmail(token)).text(),
        await (await verifyEmail('X'.repeat(43))).text(),
      ];

      const output = [...bodies, ...logger.lines].join('\n');
      expect(output).not.toContain(token);
      expect(logger.lines.join('\n')).not.toContain(email);
    });

    it('limits resends per email, whatever IP they come from', async () => {
      const { email } = RESEND_VERIFICATION_RATE_LIMITS;

      const statuses: number[] = [];
      for (let index = 0; index <= email.limit; index++) {
        // A new IP per request (the default).
        statuses.push((await resend('flooded-resend@example.com')).status);
      }

      expect(statuses.slice(0, -1)).toEqual(new Array(email.limit).fill(202));
      expect(statuses.at(-1)).toBe(429);
    });

    it('limits resends per IP', async () => {
      const { ip } = RESEND_VERIFICATION_RATE_LIMITS;

      const statuses: number[] = [];
      for (let index = 0; index <= ip.limit; index++) {
        const response = await resend(
          `resend-ip-${index}@example.com`,
          '192.0.2.70',
        );
        statuses.push(response.status);
      }

      expect(statuses.slice(0, -1)).toEqual(new Array(ip.limit).fill(202));
      expect(statuses.at(-1)).toBe(429);
    });

    it('limits verification attempts per IP', async () => {
      const { ip } = VERIFY_EMAIL_RATE_LIMITS;

      const statuses: number[] = [];
      for (let index = 0; index <= ip.limit; index++) {
        const response = await post(
          'verify-email',
          { token: 'A'.repeat(43) },
          undefined,
          '192.0.2.71',
        );
        statuses.push(response.status);
      }

      expect(statuses.slice(0, -1)).toEqual(new Array(ip.limit).fill(400));
      expect(statuses.at(-1)).toBe(429);
    });
  });

  describe('GET /api/auth/config', () => {
    it('tells the web app that email auth is enabled', async () => {
      appConfig.EMAIL_AUTH_ENABLED = true;

      const response = await fetch(`${baseUrl}/api/auth/config`);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        emailAuthEnabled: true,
      });
    });
  });

  describe('with email auth disabled', () => {
    beforeEach(() => {
      appConfig.EMAIL_AUTH_ENABLED = false;
    });

    afterEach(() => {
      appConfig.EMAIL_AUTH_ENABLED = true;
    });

    it('tells the web app that email auth is disabled', async () => {
      const response = await fetch(`${baseUrl}/api/auth/config`);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        emailAuthEnabled: false,
      });
    });

    it('rejects every email-auth write with EMAIL_AUTH_DISABLED', async () => {
      const responses = await Promise.all([
        post('sign-up', {
          name: 'Ana',
          email: 'ana@example.com',
          password: PASSWORD,
          clinicName: 'Consultorio',
        }),
        post('verify-email', { token: 'A'.repeat(43) }),
        post('resend-verification', { email: 'ana@example.com' }),
        post('forgot-password', { email: 'ana@example.com' }),
        post('reset-password', { token: 'A'.repeat(43), password: PASSWORD }),
      ]);

      expect(responses.map((response) => response.status)).toEqual([
        403, 403, 403, 403, 403,
      ]);
      for (const response of responses) {
        expect(await errorBody(response)).toMatchObject({
          statusCode: 403,
          code: 'EMAIL_AUTH_DISABLED',
        });
      }
    });

    it('still signs in a user with an existing password', async () => {
      await insertUser(connection.db, {
        email: 'legacy-password@example.com',
        passwordHash,
        emailVerifiedAt: VERIFIED_AT,
      });

      const response = await signIn('legacy-password@example.com', PASSWORD);

      expect(response.status).toBe(200);
    });
  });

  it('never puts the password or its hash in a response or a log', async () => {
    await insertUser(connection.db, {
      email: 'leak@example.com',
      passwordHash,
    });

    const bodies = await Promise.all(
      [
        signIn('leak@example.com', PASSWORD),
        signIn('leak@example.com', `${PASSWORD}!`),
        signIn('nobody-else@example.com', PASSWORD),
      ].map(async (response) => (await response).text()),
    );

    const output = [...bodies, ...logger.lines].join('\n');
    expect(output).not.toContain(PASSWORD);
    expect(output).not.toContain(passwordHash);
    expect(output).not.toContain('$argon2id$');
  });
});
