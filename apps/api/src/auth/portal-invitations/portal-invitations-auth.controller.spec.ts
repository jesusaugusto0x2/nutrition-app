import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { apiErrorSchema, portalInvitationLookupSchema } from '@nutri/schemas';
import cookieParser from 'cookie-parser';
import { and, eq } from 'drizzle-orm';
import { AppModule } from '../../app.module';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import type { DatabaseConnection } from '../../database/client';
import { DATABASE_CONNECTION } from '../../database/database.tokens';
import {
  patientAccess,
  patients,
  portalInvitations,
  users,
} from '../../database/schema';
import {
  insertClinic,
  insertPatient,
  insertPatientAccess,
  insertUser,
} from '../../database/testing/fixtures';
import { createTestDatabase } from '../../database/testing/test-database';
import { MAIL_TRANSPORT } from '../../mail/mail-transport';
import { FakeMailTransport } from '../../mail/testing/fake-mail-transport';
import {
  IP_THROTTLER,
  PORTAL_INVITATION_ACCEPT_RATE_LIMITS,
} from '../rate-limit/rate-limit';
import { DEVELOPMENT_SESSION_COOKIE } from '../sessions/session-cookie';
import { SessionsService } from '../sessions/sessions.service';
import { generateOpaqueToken, hashOpaqueToken } from '../tokens/opaque-token';

const APP_ORIGIN = 'https://app.example.com';
const PASSWORD = 'a long enough passphrase for the portal';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The invitee's side of portal invitations (#132), through the whole
 * application: real guards (session, CSRF, rate limit), real database.
 */
describe('PortalInvitationsAuthController', () => {
  const mail = new FakeMailTransport();
  const config: Partial<AppConfig> = {
    NODE_ENV: 'test',
    APP_ORIGIN,
    MAIL_FROM: 'Mi consulta <no-reply@example.com>',
    CLIENT_IP_SOURCE: 'x-real-ip',
    EMAIL_AUTH_ENABLED: true,
  };
  let connection: DatabaseConnection;
  let app: INestApplication;
  let baseUrl: string;
  let sessions: SessionsService;

  beforeAll(async () => {
    connection = await createTestDatabase();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(config)
      .overrideProvider(DATABASE_CONNECTION)
      .useValue(connection)
      .overrideProvider(MAIL_TRANSPORT)
      .useValue(mail)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    sessions = moduleRef.get(SessionsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    config.EMAIL_AUTH_ENABLED = true;
    mail.sent.length = 0;
  });

  // A new client IP per request unless a test picks one, so tests do not
  // share a per-IP rate-limit counter.
  let lastIp = 0;
  function nextIp(): string {
    lastIp += 1;
    return `10.${(lastIp >> 16) & 255}.${(lastIp >> 8) & 255}.${lastIp & 255}`;
  }

  function request(
    path: string,
    {
      token,
      ip = nextIp(),
      headers,
      ...init
    }: RequestInit & {
      token?: string;
      ip?: string;
      headers?: Record<string, string>;
    } = {},
  ) {
    return fetch(`${baseUrl}/api/auth/portal-invitations/${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
        'x-real-ip': ip,
        ...(token && { cookie: `${DEVELOPMENT_SESSION_COOKIE}=${token}` }),
        ...headers,
      },
    });
  }

  async function errorCode(response: Response) {
    return apiErrorSchema.parse(await response.json()).code;
  }

  async function signedIn(userId: string): Promise<string> {
    return (await sessions.create(userId, 'Test agent')).token;
  }

  async function invite(
    email: string,
    overrides: Partial<typeof portalInvitations.$inferInsert> = {},
  ) {
    const clinic = await insertClinic(connection.db, 'Nutrición Rojas');
    const patient = await insertPatient(connection.db, clinic.id, {
      firstName: 'Sofía',
    });
    const inviter = await insertUser(connection.db, { name: 'Carmen Rojas' });
    const token = generateOpaqueToken();
    await connection.db.insert(portalInvitations).values({
      patientId: patient.id,
      clinicId: clinic.id,
      invitedEmail: email,
      inviteeType: 'guardian',
      tokenHash: hashOpaqueToken(token),
      sentAt: new Date(),
      expiresAt: new Date(Date.now() + 7 * DAY_MS),
      createdByUserId: inviter.id,
      ...overrides,
    });
    return { token, clinic, patient, inviter };
  }

  async function invitationOf(token: string) {
    const [row] = await connection.db
      .select()
      .from(portalInvitations)
      .where(eq(portalInvitations.tokenHash, hashOpaqueToken(token)));
    return row;
  }

  async function userByEmail(email: string) {
    const [user] = await connection.db
      .select()
      .from(users)
      .where(eq(users.email, email));
    return user;
  }

  async function grants(userId: string, patientId: string) {
    return connection.db
      .select()
      .from(patientAccess)
      .where(
        and(
          eq(patientAccess.userId, userId),
          eq(patientAccess.patientId, patientId),
        ),
      );
  }

  describe('GET /api/auth/portal-invitations/:token', () => {
    it('shows a pending invitation without a session, and nothing more', async () => {
      const { token } = await invite('guardian@example.com');

      const response = await request(token);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        state: 'pending',
        invitation: {
          inviterName: 'Carmen Rojas',
          clinicName: 'Nutrición Rojas',
          patientFirstName: 'Sofía',
          inviteeType: 'guardian',
          invitedEmail: 'guardian@example.com',
          expiresAt: expect.any(String),
        },
      });
    });

    it('answers the same whether or not the email has an account', async () => {
      await insertUser(connection.db, { email: 'has.account@example.com' });
      const withAccount = await invite('has.account@example.com');
      const withoutAccount = await invite('no.account@example.com');

      const [a, b] = await Promise.all([
        request(withAccount.token).then(async (r) =>
          portalInvitationLookupSchema.parse(await r.json()),
        ),
        request(withoutAccount.token).then(async (r) =>
          portalInvitationLookupSchema.parse(await r.json()),
        ),
      ]);

      expect(a.state).toBe('pending');
      expect(b.state).toBe('pending');
      // Same fields; only the email and the expiry instant differ.
      expect({ ...a.invitation, invitedEmail: '', expiresAt: '' }).toEqual({
        ...b.invitation,
        invitedEmail: '',
        expiresAt: '',
      });
    });

    it.each([
      ['expired', { expiresAt: new Date(Date.now() - 1000) }],
      ['used', { acceptedAt: new Date() }],
      ['invalid', { cancelledAt: new Date() }],
    ])('shows only the state of a %s link', async (state, overrides) => {
      const { token } = await invite('closed@example.com', overrides);

      const response = await request(token);

      expect(await response.json()).toEqual({ state, invitation: null });
    });

    it('answers invalid for an unknown or malformed token', async () => {
      const unknown = await request(generateOpaqueToken());
      const malformed = await request('not-a-token');

      expect(await unknown.json()).toEqual({
        state: 'invalid',
        invitation: null,
      });
      expect(await malformed.json()).toEqual({
        state: 'invalid',
        invitation: null,
      });
    });
  });

  describe('POST /api/auth/portal-invitations/:token/accept-with-password', () => {
    function acceptWithPassword(
      token: string,
      body: object = { name: 'Rosa Herrera', password: PASSWORD },
      init: { ip?: string; headers?: Record<string, string> } = {},
    ) {
      return request(`${token}/accept-with-password`, {
        method: 'POST',
        body: JSON.stringify(body),
        ...init,
      });
    }

    it('creates an unverified account with the grant, then emails the verification link', async () => {
      const { token, patient, inviter } = await invite(
        'new.guardian@example.com',
      );

      const response = await acceptWithPassword(token);

      expect(response.status).toBe(202);
      expect(response.headers.getSetCookie()).toEqual([]);
      await vi.waitFor(async () => {
        expect(await userByEmail('new.guardian@example.com')).toBeDefined();
      });
      const user = await userByEmail('new.guardian@example.com');
      expect(user).toMatchObject({
        name: 'Rosa Herrera',
        emailVerifiedAt: null,
      });
      expect(user.passwordHash).not.toContain(PASSWORD);
      expect(await grants(user.id, patient.id)).toEqual([
        expect.objectContaining({
          relationship: 'guardian',
          invitedByUserId: inviter.id,
        }),
      ]);
      expect((await invitationOf(token)).acceptedAt).toBeInstanceOf(Date);
      await vi.waitFor(() => {
        expect(mail.sent.map((message) => message.to)).toEqual([
          'new.guardian@example.com',
        ]);
      });
      expect(mail.sent[0].text).toContain('/verify-email?token=');
    });

    it('changes nothing for an email that already has an account, and notifies its owner', async () => {
      const existing = await insertUser(connection.db, {
        email: 'existing@example.com',
        name: 'Ana',
        passwordHash: 'stored-hash',
        emailVerifiedAt: new Date(),
      });
      const { token, patient } = await invite('existing@example.com');

      const response = await acceptWithPassword(token);

      expect(response.status).toBe(202);
      await vi.waitFor(() => {
        expect(mail.sent.map((message) => message.to)).toEqual([
          'existing@example.com',
        ]);
      });
      expect(await userByEmail('existing@example.com')).toMatchObject({
        name: 'Ana',
        passwordHash: 'stored-hash',
      });
      expect(await grants(existing.id, patient.id)).toEqual([]);
      expect((await invitationOf(token)).acceptedAt).toBeNull();
    });

    it.each([
      [
        'expired',
        { expiresAt: new Date(Date.now() - 1000) },
        410,
        'INVITATION_EXPIRED',
      ],
      ['used', { acceptedAt: new Date() }, 409, 'INVITATION_USED'],
      ['cancelled', { cancelledAt: new Date() }, 404, 'INVITATION_INVALID'],
    ])('refuses a %s link', async (_case, overrides, status, code) => {
      const { token } = await invite(`closed.${status}@example.com`, overrides);

      const response = await acceptWithPassword(token);

      expect(response.status).toBe(status);
      await expect(errorCode(response)).resolves.toBe(code);
      expect(await userByEmail(`closed.${status}@example.com`)).toBeUndefined();
    });

    it('refuses a compromised password before anything else', async () => {
      const { token } = await invite('weak@example.com');

      const response = await acceptWithPassword(token, {
        name: 'Rosa',
        password: 'passwordpassword',
      });

      expect(response.status).toBe(400);
      await expect(errorCode(response)).resolves.toBe('COMPROMISED_PASSWORD');
    });

    it('refuses a short password', async () => {
      const { token } = await invite('short@example.com');

      const response = await acceptWithPassword(token, {
        name: 'Rosa',
        password: 'short',
      });

      expect(response.status).toBe(400);
    });

    it('is off while email auth is disabled', async () => {
      config.EMAIL_AUTH_ENABLED = false;
      const { token } = await invite('off@example.com');

      const response = await acceptWithPassword(token);

      expect(response.status).toBe(403);
      await expect(errorCode(response)).resolves.toBe('EMAIL_AUTH_DISABLED');
      expect(await userByEmail('off@example.com')).toBeUndefined();
    });

    it('rejects a request from another origin (CSRF)', async () => {
      const { token } = await invite('csrf@example.com');

      const response = await acceptWithPassword(token, undefined, {
        headers: { origin: 'https://evil.example' },
      });

      expect(response.status).toBe(403);
      expect(await userByEmail('csrf@example.com')).toBeUndefined();
      expect((await invitationOf(token)).acceptedAt).toBeNull();
    });

    it('is rate limited per IP', async () => {
      const ip = nextIp();
      const { limit } = PORTAL_INVITATION_ACCEPT_RATE_LIMITS[IP_THROTTLER];
      const unknown = generateOpaqueToken();
      for (let attempt = 0; attempt < limit; attempt++) {
        expect(
          (await acceptWithPassword(unknown, undefined, { ip })).status,
        ).toBe(404);
      }

      expect(
        (await acceptWithPassword(unknown, undefined, { ip })).status,
      ).toBe(429);
    });
  });

  describe('POST /api/auth/portal-invitations/:token/accept', () => {
    function accept(token: string, session?: string, origin = APP_ORIGIN) {
      return request(`${token}/accept`, {
        method: 'POST',
        token: session,
        headers: { origin },
      });
    }

    it('adds the profile to the signed-in account of the invited email', async () => {
      const user = await insertUser(connection.db, {
        email: 'signed.in@example.com',
        emailVerifiedAt: new Date(),
      });
      const { token, patient, inviter } = await invite('signed.in@example.com');

      const response = await accept(token, await signedIn(user.id));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ patientId: patient.id });
      expect(await grants(user.id, patient.id)).toEqual([
        expect.objectContaining({
          invitedByUserId: inviter.id,
          revokedAt: null,
        }),
      ]);
      expect((await invitationOf(token)).acceptedAt).toBeInstanceOf(Date);
    });

    it('refuses an invitation of an archived patient and grants nothing', async () => {
      const user = await insertUser(connection.db, {
        email: 'archived.guardian@example.com',
        emailVerifiedAt: new Date(),
      });
      const { token, patient } = await invite('archived.guardian@example.com');
      await connection.db
        .update(patients)
        .set({ archivedAt: new Date() })
        .where(eq(patients.id, patient.id));

      const response = await accept(token, await signedIn(user.id));

      expect(response.status).toBe(404);
      await expect(errorCode(response)).resolves.toBe('INVITATION_INVALID');
      expect(await grants(user.id, patient.id)).toEqual([]);
      expect((await invitationOf(token)).acceptedAt).toBeNull();
    });

    it('works for a staff account too (a nutritionist who is also a patient)', async () => {
      const staff = await insertUser(connection.db, {
        email: 'staff.patient@example.com',
      });
      const ownClinic = await insertClinic(connection.db);
      await connection.db.execute(
        // A membership makes the account staff; acceptance must not care.
        `insert into memberships (user_id, clinic_id, role) values ('${staff.id}', '${ownClinic.id}', 'owner')`,
      );
      const { token, patient } = await invite('staff.patient@example.com');

      const response = await accept(token, await signedIn(staff.id));

      expect(response.status).toBe(200);
      expect(await grants(staff.id, patient.id)).toHaveLength(1);
    });

    it('refuses a session with another email and changes nothing', async () => {
      const other = await insertUser(connection.db, {
        email: 'other.account@example.com',
      });
      const { token, patient } = await invite('the.invited@example.com');

      const response = await accept(token, await signedIn(other.id));

      expect(response.status).toBe(403);
      await expect(errorCode(response)).resolves.toBe(
        'INVITATION_EMAIL_MISMATCH',
      );
      expect(await grants(other.id, patient.id)).toEqual([]);
      expect((await invitationOf(token)).acceptedAt).toBeNull();
    });

    it('requires a session', async () => {
      const { token } = await invite('nobody.signed@example.com');

      const response = await accept(token);

      expect(response.status).toBe(401);
      expect((await invitationOf(token)).acceptedAt).toBeNull();
    });

    it('rejects a request from another origin (CSRF)', async () => {
      const user = await insertUser(connection.db, {
        email: 'csrf.signed@example.com',
      });
      const { token } = await invite('csrf.signed@example.com');

      const response = await accept(
        token,
        await signedIn(user.id),
        'https://evil.example',
      );

      expect(response.status).toBe(403);
      expect((await invitationOf(token)).acceptedAt).toBeNull();
    });

    it('reactivates a revoked grant instead of adding a second one', async () => {
      const user = await insertUser(connection.db, {
        email: 'came.back@example.com',
      });
      const { token, patient } = await invite('came.back@example.com');
      const revoked = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        { revokedAt: new Date('2026-11-01T00:00:00.000Z') },
      );

      const response = await accept(token, await signedIn(user.id));

      expect(response.status).toBe(200);
      expect(await grants(user.id, patient.id)).toEqual([
        expect.objectContaining({ id: revoked.id, revokedAt: null }),
      ]);
    });

    it('grants once when the same link is accepted twice at the same time', async () => {
      const user = await insertUser(connection.db, {
        email: 'double.click@example.com',
      });
      const session = await signedIn(user.id);
      const { token, patient } = await invite('double.click@example.com');

      const statuses = await Promise.all([
        accept(token, session).then((r) => r.status),
        accept(token, session).then((r) => r.status),
      ]);

      expect(statuses.sort()).toEqual([200, 409]);
      expect(await grants(user.id, patient.id)).toHaveLength(1);
    });

    it('refuses a link that was already used', async () => {
      const user = await insertUser(connection.db, {
        email: 'used.link@example.com',
      });
      const { token } = await invite('used.link@example.com', {
        acceptedAt: new Date(),
      });

      const response = await accept(token, await signedIn(user.id));

      expect(response.status).toBe(409);
      await expect(errorCode(response)).resolves.toBe('INVITATION_USED');
    });
  });
});
