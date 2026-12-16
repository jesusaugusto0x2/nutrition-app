import { Controller, Get, type INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import {
  apiErrorSchema,
  authMeSchema,
  homeSchema,
  type AuthUser,
  patientSchema,
  portalAccessSchema,
  portalInvitationWithLinkSchema,
  portalMeSchema,
  portalProgressSchema,
} from '@nutri/schemas';
import { calendarDateIn } from '@nutri/utils';
import cookieParser from 'cookie-parser';
import { and, eq } from 'drizzle-orm';
import { AppModule } from './app.module';
import { AUTH_CLEANUP_JOB } from './auth/cleanup/auth-cleanup.job';
import { PasswordHasher } from './auth/passwords/password-hasher';
import { DEVELOPMENT_SESSION_COOKIE } from './auth/sessions/session-cookie';
import { SessionsService } from './auth/sessions/sessions.service';
import { hashOpaqueToken } from './auth/tokens/opaque-token';
import { CurrentUser } from './common/decorators/current-user.decorator';
import { PortalAccess } from './common/decorators/portal-access.decorator';
import { PortalPatientIds } from './common/decorators/portal-patient-ids.decorator';
import { APP_CONFIG } from './config/app-config';
import type { DatabaseConnection } from './database/client';
import { DATABASE_CONNECTION } from './database/database.tokens';
import {
  clinics,
  nutritionHistories,
  patientAccess,
  patients,
  portalInvitations,
  sessions as sessionsTable,
} from './database/schema';
import {
  insertClinic,
  insertConsultation,
  insertMembership,
  insertPatient,
  insertPatientAccess,
  insertSession,
  insertUser,
} from './database/testing/fixtures';
import { createTestDatabase } from './database/testing/test-database';
import { MAIL_TRANSPORT } from './mail/mail-transport';
import { FakeMailTransport } from './mail/testing/fake-mail-transport';

const APP_ORIGIN = 'https://app.example.com';
const PASSWORD = 'correct horse battery staple';
const UNKNOWN_ID = '00000000-0000-4000-8000-0000000000ff';

// Probes for guard behavior that no real route shows on its own: one has no
// access decorator at all, the other only exposes what the portal guard sets.
@Controller('test-probe')
class ProbeController {
  @Get('session-only')
  sessionOnly(@CurrentUser() user: AuthUser) {
    return { userId: user.id };
  }

  @PortalAccess()
  @Get('portal')
  portal(@PortalPatientIds() patientIds: string[]) {
    return { patientIds };
  }
}

/** The whole application, through its real guards, on an in-process database. */
describe('AppModule', () => {
  let connection: DatabaseConnection;
  let app: INestApplication;
  let baseUrl: string;
  let sessions: SessionsService;
  let passwordHash: string;

  beforeAll(async () => {
    connection = await createTestDatabase();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(APP_CONFIG)
      .useValue({
        NODE_ENV: 'test',
        APP_ORIGIN,
        MAIL_FROM: 'Mi consulta <no-reply@example.com>',
        CLIENT_IP_SOURCE: 'socket',
        EMAIL_AUTH_ENABLED: true,
      })
      .overrideProvider(DATABASE_CONNECTION)
      .useValue(connection)
      .overrideProvider(MAIL_TRANSPORT)
      .useValue(new FakeMailTransport())
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    sessions = moduleRef.get(SessionsService);
    passwordHash = await moduleRef.get(PasswordHasher).hash(PASSWORD);
  });

  afterAll(async () => {
    // Also closes the connection, through DatabaseModule's shutdown hook.
    await app.close();
  });

  /** Sends what the web app sends; `headers` override it. */
  function request(
    path: string,
    token?: string,
    {
      headers,
      ...init
    }: RequestInit & { headers?: Record<string, string> } = {},
  ) {
    return fetch(`${baseUrl}/api/${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        origin: APP_ORIGIN,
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

  /** A staff user of a new clinic, signed in. */
  async function staffUser() {
    const clinic = await insertClinic(connection.db);
    const user = await insertUser(connection.db);
    await insertMembership(connection.db, user.id, clinic.id);
    return { clinic, user, token: await signedIn(user.id) };
  }

  /** A signed-in user with access to a patient and no membership. */
  async function portalUser() {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const user = await insertUser(connection.db);
    await insertPatientAccess(connection.db, user.id, patient.id);
    return { patient, user, token: await signedIn(user.id) };
  }

  describe('without a session', () => {
    it('answers 401 on clinic routes', async () => {
      const response = await request('clinic/patients');

      expect(response.status).toBe(401);
      await expect(errorCode(response)).resolves.toBe('UNAUTHORIZED');
    });

    it('answers 401 on every clinic route shape', async () => {
      const statuses = await Promise.all([
        request(`clinic/patients/${UNKNOWN_ID}`).then((r) => r.status),
        request('clinic/home').then((r) => r.status),
        request(`clinic/patients/${UNKNOWN_ID}/consultations`).then(
          (r) => r.status,
        ),
        request('clinic/patients', undefined, {
          method: 'POST',
          body: '{}',
        }).then((r) => r.status),
      ]);

      expect(statuses).toEqual([401, 401, 401, 401]);
    });

    it('answers 401 on a route with no access decorator', async () => {
      const response = await request('test-probe/session-only');

      expect(response.status).toBe(401);
    });

    it('answers 401 on portal routes', async () => {
      const response = await request('test-probe/portal');

      expect(response.status).toBe(401);
    });

    it('serves the health check', async () => {
      const response = await request('health');

      expect(response.status).toBe(200);
    });

    it('still answers 404 for unknown routes', async () => {
      const response = await request('does-not-exist');

      expect(response.status).toBe(404);
    });

    it('lets the public auth routes through', async () => {
      const post = (path: string, body: unknown) =>
        request(`auth/${path}`, undefined, {
          method: 'POST',
          body: JSON.stringify(body),
        }).then((response) => response.status);

      await expect(post('sign-out', {})).resolves.toBe(204);
      await expect(
        post('forgot-password', { email: 'nobody@example.com' }),
      ).resolves.toBe(202);
      await expect(
        post('sign-in', { email: 'nobody@example.com', password: PASSWORD }),
      ).resolves.toBe(401);
      // Reaches the handler: the guard would not look at the body.
      await expect(post('reset-password', {})).resolves.toBe(400);
    });
  });

  describe('with a session cookie', () => {
    it('rejects a token that is not a session', async () => {
      const response = await request('clinic/patients', 'a'.repeat(43));

      expect(response.status).toBe(401);
    });

    it('rejects a malformed token', async () => {
      const response = await request('clinic/patients', 'not-a-token');

      expect(response.status).toBe(401);
    });

    it('rejects a revoked session', async () => {
      const { token } = await staffUser();
      await sessions.revokeByToken(token);

      const response = await request('clinic/patients', token);

      expect(response.status).toBe(401);
    });

    it('accepts the cookie set by signing in', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db, {
        passwordHash,
        emailVerifiedAt: new Date(),
      });
      await insertMembership(connection.db, user.id, clinic.id);

      const signIn = await request('auth/sign-in', undefined, {
        method: 'POST',
        body: JSON.stringify({ email: user.email, password: PASSWORD }),
      });
      const cookie = signIn.headers.getSetCookie()[0];
      const token = cookie.split(';')[0].split('=')[1];
      const response = await request('clinic/patients', token);

      expect(signIn.status).toBe(200);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual([
        expect.objectContaining({ id: patient.id }),
      ]);
    });

    it('exposes the user through @CurrentUser()', async () => {
      const { user, token } = await staffUser();

      const response = await request('test-probe/session-only', token);

      await expect(response.json()).resolves.toEqual({ userId: user.id });
    });
  });

  describe('CSRF protection', () => {
    it('rejects a sign-in from another origin before checking credentials', async () => {
      const user = await insertUser(connection.db, { passwordHash });

      const response = await request('auth/sign-in', undefined, {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
        body: JSON.stringify({ email: user.email, password: PASSWORD }),
      });

      expect(response.status).toBe(403);
      await expect(errorCode(response)).resolves.toBe('FORBIDDEN');
      expect(response.headers.getSetCookie()).toEqual([]);
    });

    it('rejects Sec-Fetch-Site: cross-site before checking the session', async () => {
      const response = await request('clinic/patients', undefined, {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site' },
        body: '{}',
      });

      expect(response.status).toBe(403);
    });

    it('does not let a forged request change a patient of the signed-in user', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id, {
        firstName: 'Original',
      });

      const response = await request(`clinic/patients/${patient.id}`, token, {
        method: 'PATCH',
        headers: { origin: 'https://evil.example' },
        body: JSON.stringify({ firstName: 'Changed' }),
      });
      const [row] = await connection.db
        .select({ firstName: patients.firstName })
        .from(patients)
        .where(eq(patients.id, patient.id));

      expect(response.status).toBe(403);
      expect(row.firstName).toBe('Original');
    });

    it('rejects a write with neither Origin nor Referer', async () => {
      const response = await fetch(`${baseUrl}/api/auth/sign-out`, {
        method: 'POST',
      });

      expect(response.status).toBe(403);
    });

    it('lets the app write', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);

      const response = await request(`clinic/patients/${patient.id}`, token, {
        method: 'PATCH',
        headers: { 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ firstName: 'Changed' }),
      });

      expect(response.status).toBe(200);
    });

    it('does not check reads', async () => {
      const response = await request('health', undefined, {
        headers: {
          'sec-fetch-site': 'cross-site',
          origin: 'https://evil.example',
        },
      });

      expect(response.status).toBe(200);
    });
  });

  describe('clinic isolation', () => {
    it('lists only the patients of the clinic of the user', async () => {
      const { clinic, token } = await staffUser();
      const own = await insertPatient(connection.db, clinic.id);
      const other = await staffUser();
      await insertPatient(connection.db, other.clinic.id);

      const response = await request('clinic/patients', token);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual([
        expect.objectContaining({ id: own.id }),
      ]);
    });

    it("gets 404 for another clinic's patient", async () => {
      const { clinic, token } = await staffUser();
      const own = await insertPatient(connection.db, clinic.id);
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);

      const ownResponse = await request(`clinic/patients/${own.id}`, token);
      const foreignResponse = await request(
        `clinic/patients/${foreign.id}`,
        token,
      );

      expect(ownResponse.status).toBe(200);
      expect(foreignResponse.status).toBe(404);
    });

    it("answers exactly as for a missing patient on another clinic's id", async () => {
      const { token } = await staffUser();
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);

      const foreignResponse = await request(
        `clinic/patients/${foreign.id}`,
        token,
      );
      const missingResponse = await request(
        `clinic/patients/${UNKNOWN_ID}`,
        token,
      );

      expect(foreignResponse.status).toBe(missingResponse.status);
      await expect(errorCode(foreignResponse)).resolves.toBe(
        await errorCode(missingResponse),
      );
    });

    it("cannot update another clinic's patient", async () => {
      const { token } = await staffUser();
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id, {
        firstName: 'Original',
      });

      const response = await request(`clinic/patients/${foreign.id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ firstName: 'Changed' }),
      });
      const [row] = await connection.db
        .select({ firstName: patients.firstName })
        .from(patients)
        .where(eq(patients.id, foreign.id));

      expect(response.status).toBe(404);
      expect(row.firstName).toBe('Original');
    });

    it("records a view of the clinic's own patient only", async () => {
      const { clinic, token } = await staffUser();
      const own = await insertPatient(connection.db, clinic.id);
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);

      const ownResponse = await request(
        `clinic/patients/${own.id}/views`,
        token,
        { method: 'POST' },
      );
      const foreignResponse = await request(
        `clinic/patients/${foreign.id}/views`,
        token,
        { method: 'POST' },
      );
      const viewedAt = async (id: string) => {
        const [row] = await connection.db
          .select({ lastViewedAt: patients.lastViewedAt })
          .from(patients)
          .where(eq(patients.id, id));
        return row.lastViewedAt;
      };

      expect(ownResponse.status).toBe(204);
      expect(foreignResponse.status).toBe(404);
      await expect(viewedAt(own.id)).resolves.toBeInstanceOf(Date);
      await expect(viewedAt(foreign.id)).resolves.toBeNull();
    });

    it("never shows another clinic's data on the home screen", async () => {
      // New clinics default to Caracas time.
      const today = calendarDateIn('America/Caracas', new Date());
      const viewedAt = new Date();
      const { clinic, token } = await staffUser();
      const own = await insertPatient(connection.db, clinic.id, {
        lastViewedAt: viewedAt,
      });
      const ownConsultation = await insertConsultation(
        connection.db,
        clinic.id,
        own.id,
        { date: today },
      );
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id, {
        lastViewedAt: viewedAt,
      });
      await insertConsultation(connection.db, other.clinic.id, foreign.id, {
        date: today,
      });

      const response = await request('clinic/home', token);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        date: today,
        todayCount: 1,
        patientCount: 1,
        todayConsultations: [
          { id: ownConsultation.id, patient: { id: own.id } },
        ],
        recentPatients: [{ id: own.id }],
      });
      expect(JSON.stringify(body)).not.toMatch(
        /clinicId|deletedAt|lastViewedAt/,
      );
    });

    it('answers the hour and the derived type of each consultation', async () => {
      const today = calendarDateIn('America/Caracas', new Date());
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const path = `clinic/patients/${patient.id}/consultations`;
      const post = (body: object) =>
        request(path, token, { method: 'POST', body: JSON.stringify(body) });

      const morning = await post({
        date: today,
        time: '09:15',
        weightKg: 70,
        type: 'follow_up',
      });
      const noHour = await post({ date: today, weightKg: 69.5 });
      const badHour = await post({ date: today, time: '25:00', weightKg: 70 });

      expect(morning.status).toBe(201);
      await expect(morning.json()).resolves.toMatchObject({
        time: '09:15',
        type: 'first',
      });
      await expect(noHour.json()).resolves.toMatchObject({
        time: null,
        type: 'follow_up',
      });
      expect(badHour.status).toBe(400);
      expect(apiErrorSchema.parse(await badHour.json()).details).toEqual([
        expect.objectContaining({ path: 'time' }),
      ]);
      const home = homeSchema.parse(
        await (await request('clinic/home', token)).json(),
      );
      expect(
        home.todayConsultations.map(({ time, type }) => [time, type]),
      ).toEqual([
        ['09:15', 'first'],
        [null, 'follow_up'],
      ]);
    });

    it("cannot read another clinic's consultations", async () => {
      const { token } = await staffUser();
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);
      await insertConsultation(connection.db, other.clinic.id, foreign.id);

      const response = await request(
        `clinic/patients/${foreign.id}/consultations`,
        token,
      );

      expect(response.status).toBe(404);
    });

    it("cannot read or write another clinic's nutrition history", async () => {
      const { clinic, token } = await staffUser();
      const own = await insertPatient(connection.db, clinic.id);
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);
      const body = JSON.stringify({
        historyDate: '2026-03-10',
        clinicalDiagnosis: 'Estreñimiento.',
        antecedents: { stress: 'yes', lowBackPain: 'unanswered' },
      });
      const put = (id: string) =>
        request(`clinic/patients/${id}/history`, token, {
          method: 'PUT',
          body,
        });

      const ownPut = await put(own.id);
      const foreignPut = await put(foreign.id);
      const ownGet = await request(`clinic/patients/${own.id}/history`, token);
      const foreignGet = await request(
        `clinic/patients/${foreign.id}/history`,
        token,
      );
      const foreignRows = await connection.db
        .select()
        .from(nutritionHistories)
        .where(eq(nutritionHistories.patientId, foreign.id));

      expect(ownPut.status).toBe(200);
      expect(foreignPut.status).toBe(404);
      expect(foreignGet.status).toBe(404);
      expect(foreignRows).toEqual([]);
      const ownBody = await ownGet.json();
      expect(ownBody).toMatchObject({
        history: {
          patientId: own.id,
          clinicalDiagnosis: 'Estreñimiento.',
          antecedents: { stress: 'yes', lowBackPain: 'unanswered' },
        },
      });
      expect(JSON.stringify(ownBody)).not.toMatch(/clinicId|deletedAt/);
    });
  });

  describe('clinic time zone', () => {
    // UTC+14 and UTC−11 are 25 hours apart: at any instant the first zone's
    // date is one or two days after the second's, so these cases never
    // depend on the hour the suite runs.
    const AHEAD = 'Pacific/Kiritimati';
    const BEHIND = 'Pacific/Pago_Pago';

    async function staffIn(timeZone: string, role?: 'nutritionist') {
      const clinic = await insertClinic(connection.db, 'Zone clinic', timeZone);
      const user = await insertUser(connection.db);
      await insertMembership(connection.db, user.id, clinic.id, {
        ...(role && { role }),
      });
      return { clinic, token: await signedIn(user.id) };
    }

    it("judges «not in the future» with each clinic's own today", async () => {
      const ahead = await staffIn(AHEAD);
      const behind = await staffIn(BEHIND);
      const aheadPatient = await insertPatient(connection.db, ahead.clinic.id);
      const behindPatient = await insertPatient(
        connection.db,
        behind.clinic.id,
      );
      const aheadToday = calendarDateIn(AHEAD, new Date());
      const body = JSON.stringify({ date: aheadToday, weightKg: 70 });

      const accepted = await request(
        `clinic/patients/${aheadPatient.id}/consultations`,
        ahead.token,
        { method: 'POST', body },
      );
      const rejected = await request(
        `clinic/patients/${behindPatient.id}/consultations`,
        behind.token,
        { method: 'POST', body },
      );

      expect(accepted.status).toBe(201);
      expect(rejected.status).toBe(400);
      const error = apiErrorSchema.parse(await rejected.json());
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.details).toEqual([
        expect.objectContaining({ path: 'date', code: 'custom' }),
      ]);
    });

    it("dates the home screen in the clinic's zone", async () => {
      const ahead = await staffIn(AHEAD);
      const behind = await staffIn(BEHIND);
      const now = new Date();

      const [aheadHome, behindHome] = await Promise.all([
        request('clinic/home', ahead.token).then(async (r) =>
          homeSchema.parse(await r.json()),
        ),
        request('clinic/home', behind.token).then(async (r) =>
          homeSchema.parse(await r.json()),
        ),
      ]);

      // A request crossing midnight could see the next day; both are fine.
      expect([
        calendarDateIn(AHEAD, now),
        calendarDateIn(AHEAD, new Date()),
      ]).toContain(aheadHome.date);
      expect([
        calendarDateIn(BEHIND, now),
        calendarDateIn(BEHIND, new Date()),
      ]).toContain(behindHome.date);
      expect(aheadHome.date > behindHome.date).toBe(true);
    });

    it("gives auth/me each membership's zone", async () => {
      const { token } = await staffIn(AHEAD);

      const me = authMeSchema.parse(
        await (await request('auth/me', token)).json(),
      );

      expect(me.memberships).toEqual([
        expect.objectContaining({ timeZone: AHEAD }),
      ]);
    });

    describe('PATCH /api/clinic/settings', () => {
      async function zoneOf(clinicId: string) {
        const [row] = await connection.db
          .select({ timeZone: clinics.timeZone })
          .from(clinics)
          .where(eq(clinics.id, clinicId));
        return row.timeZone;
      }

      it("lets the owner change only their clinic's zone", async () => {
        const owner = await staffIn('America/Caracas');
        const other = await staffIn('America/Caracas');

        const response = await request('clinic/settings', owner.token, {
          method: 'PATCH',
          body: JSON.stringify({ timeZone: 'America/Bogota' }),
        });

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({
          timeZone: 'America/Bogota',
        });
        await expect(zoneOf(owner.clinic.id)).resolves.toBe('America/Bogota');
        await expect(zoneOf(other.clinic.id)).resolves.toBe('America/Caracas');
      });

      it('refuses a nutritionist with 403', async () => {
        const nutritionist = await staffIn('America/Caracas', 'nutritionist');

        const response = await request('clinic/settings', nutritionist.token, {
          method: 'PATCH',
          body: JSON.stringify({ timeZone: 'America/Bogota' }),
        });

        expect(response.status).toBe(403);
        await expect(zoneOf(nutritionist.clinic.id)).resolves.toBe(
          'America/Caracas',
        );
      });

      it('rejects an offset instead of an IANA zone', async () => {
        const owner = await staffIn('America/Caracas');

        const response = await request('clinic/settings', owner.token, {
          method: 'PATCH',
          body: JSON.stringify({ timeZone: '-05:00' }),
        });

        expect(response.status).toBe(400);
        await expect(errorCode(response)).resolves.toBe('VALIDATION_ERROR');
      });

      it('refuses a write from another origin', async () => {
        const owner = await staffIn('America/Caracas');

        const response = await request('clinic/settings', owner.token, {
          method: 'PATCH',
          body: JSON.stringify({ timeZone: 'America/Bogota' }),
          headers: { origin: 'https://evil.example.com' },
        });

        expect(response.status).toBe(403);
        await expect(zoneOf(owner.clinic.id)).resolves.toBe('America/Caracas');
      });
    });
  });

  describe('archiving a patient', () => {
    function post(path: string, token: string) {
      return request(path, token, { method: 'POST' });
    }

    async function storedArchivedAt(patientId: string) {
      const [row] = await connection.db
        .select({ archivedAt: patients.archivedAt })
        .from(patients)
        .where(eq(patients.id, patientId));
      return row.archivedAt;
    }

    it('hides the patient from the list, search and home, and restores it', async () => {
      const today = calendarDateIn('America/Caracas', new Date());
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id, {
        firstName: 'Archivable',
        lastViewedAt: new Date(),
      });
      await insertConsultation(connection.db, clinic.id, patient.id, {
        date: today,
      });

      const archived = await post(
        `clinic/patients/${patient.id}/archive`,
        token,
      );
      const archivedBody = patientSchema.parse(await archived.json());

      expect(archived.status).toBe(200);
      expect(archivedBody.archivedAt).toEqual(expect.any(String));
      expect(JSON.stringify(archivedBody)).not.toMatch(/clinicId|deletedAt/);
      const list = await (await request('clinic/patients', token)).json();
      const search = await (
        await request('clinic/patients?q=archivable', token)
      ).json();
      const archivedList = await (
        await request('clinic/patients?status=archived', token)
      ).json();
      const home = await (await request('clinic/home', token)).json();
      const profile = await request(`clinic/patients/${patient.id}`, token);
      expect(list).toEqual([]);
      expect(search).toEqual([]);
      expect(archivedList).toMatchObject([
        { id: patient.id, archivedAt: archivedBody.archivedAt },
      ]);
      expect(home).toMatchObject({
        todayCount: 0,
        todayConsultations: [],
        recentPatients: [],
        patientCount: 0,
      });
      expect(profile.status).toBe(200);
      await expect(profile.json()).resolves.toMatchObject({
        archivedAt: archivedBody.archivedAt,
      });

      const again = await post(`clinic/patients/${patient.id}/archive`, token);
      expect(again.status).toBe(200);
      await expect(again.json()).resolves.toMatchObject({
        archivedAt: archivedBody.archivedAt,
      });

      const restored = await post(
        `clinic/patients/${patient.id}/restore`,
        token,
      );
      expect(restored.status).toBe(200);
      await expect(restored.json()).resolves.toMatchObject({
        archivedAt: null,
      });
      await expect(
        (await request('clinic/patients', token)).json(),
      ).resolves.toMatchObject([{ id: patient.id }]);
    });

    it("answers another clinic's patient exactly as a missing one and changes nothing", async () => {
      const { token } = await staffUser();
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);
      const foreignArchived = await insertPatient(
        connection.db,
        other.clinic.id,
        { archivedAt: new Date('2026-12-01T10:00:00Z') },
      );

      const archive = await post(
        `clinic/patients/${foreign.id}/archive`,
        token,
      );
      const restore = await post(
        `clinic/patients/${foreignArchived.id}/restore`,
        token,
      );
      const missing = await post(
        `clinic/patients/${UNKNOWN_ID}/archive`,
        token,
      );
      const archivedList = await (
        await request('clinic/patients?status=archived', token)
      ).json();

      expect(archive.status).toBe(404);
      expect(restore.status).toBe(404);
      expect(missing.status).toBe(404);
      await expect(errorCode(archive)).resolves.toBe(await errorCode(missing));
      expect(archivedList).toEqual([]);
      await expect(storedArchivedAt(foreign.id)).resolves.toBeNull();
      await expect(storedArchivedAt(foreignArchived.id)).resolves.toEqual(
        new Date('2026-12-01T10:00:00Z'),
      );
    });

    it('forbids an assistant from archiving or restoring', async () => {
      const { clinic } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const assistant = await insertUser(connection.db);
      await insertMembership(connection.db, assistant.id, clinic.id, {
        role: 'assistant',
      });
      const token = await signedIn(assistant.id);

      const archive = await post(
        `clinic/patients/${patient.id}/archive`,
        token,
      );
      const restore = await post(
        `clinic/patients/${patient.id}/restore`,
        token,
      );

      expect(archive.status).toBe(403);
      expect(restore.status).toBe(403);
      await expect(storedArchivedAt(patient.id)).resolves.toBeNull();
    });

    it('rejects an archive without the app origin (CSRF)', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);

      const response = await request(
        `clinic/patients/${patient.id}/archive`,
        token,
        { method: 'POST', headers: { origin: 'https://evil.example.com' } },
      );

      expect(response.status).toBe(403);
      await expect(storedArchivedAt(patient.id)).resolves.toBeNull();
    });
  });

  describe('clinic access', () => {
    it('answers 403 to a portal-only user', async () => {
      const { token } = await portalUser();

      const response = await request('clinic/patients', token);

      expect(response.status).toBe(403);
      await expect(errorCode(response)).resolves.toBe('FORBIDDEN');
    });

    it('answers 403 to a user with neither a membership nor portal access', async () => {
      const user = await insertUser(connection.db);

      const response = await request(
        'clinic/patients',
        await signedIn(user.id),
      );

      expect(response.status).toBe(403);
    });

    it('does not reach the handler when the user has no membership', async () => {
      const { patient, token } = await portalUser();

      const response = await request(`clinic/patients/${patient.id}`, token);

      expect(response.status).toBe(403);
    });
  });

  describe('portal access', () => {
    it('answers 403 to a staff user without patient access', async () => {
      const { token } = await staffUser();

      const response = await request('test-probe/portal', token);

      expect(response.status).toBe(403);
      await expect(errorCode(response)).resolves.toBe('FORBIDDEN');
    });

    it('exposes only the patients of the user', async () => {
      const { patient, token } = await portalUser();
      await portalUser();

      const response = await request('test-probe/portal', token);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        patientIds: [patient.id],
      });
    });

    it('answers 403 when the only patient of the user was soft-deleted', async () => {
      const { patient, token } = await portalUser();
      await connection.db
        .update(patients)
        .set({ deletedAt: new Date() })
        .where(eq(patients.id, patient.id));

      const response = await request('test-probe/portal', token);

      expect(response.status).toBe(403);
    });

    it('allows a staff user who also has patient access', async () => {
      const { user, token } = await staffUser();
      const other = await staffUser();
      const patient = await insertPatient(connection.db, other.clinic.id);
      await insertPatientAccess(connection.db, user.id, patient.id);

      const response = await request('test-probe/portal', token);

      await expect(response.json()).resolves.toEqual({
        patientIds: [patient.id],
      });
    });
  });

  describe('portal API', () => {
    /**
     * A patient with everything the portal must never show: phone, address,
     * consultation notes and a nutrition history with diagnoses.
     */
    async function patientWithClinicalData(clinicId: string) {
      const patient = await insertPatient(connection.db, clinicId, {
        firstName: 'Laura',
        lastName: 'Méndez',
        phone: '0414-555-0132',
        address: 'SECRET-ADDRESS',
      });
      await insertConsultation(connection.db, clinicId, patient.id, {
        date: '2026-03-10',
        weightKg: 72.4,
        heightM: 1.62,
        waistCm: 84,
        notes: 'SECRET-CONSULTATION-NOTE',
      });
      await insertConsultation(connection.db, clinicId, patient.id, {
        date: '2026-06-02',
        weightKg: 66.9,
        notes: 'SECRET-SECOND-NOTE',
      });
      await connection.db.insert(nutritionHistories).values({
        patientId: patient.id,
        clinicId,
        historyDate: '2026-03-10',
        clinicalDiagnosis: 'SECRET-CLINICAL-DIAGNOSIS',
        nutritionalDiagnosis: 'SECRET-NUTRITIONAL-DIAGNOSIS',
        observations: 'SECRET-OBSERVATIONS',
      });
      return patient;
    }

    /** A portal user with a grant to a patient full of clinical data. */
    async function grantedUser(relationship: 'self' | 'guardian' = 'self') {
      const clinic = await insertClinic(connection.db, 'Nutrición Rojas');
      const inviter = await insertUser(connection.db, { name: 'Carmen Rojas' });
      await insertMembership(connection.db, inviter.id, clinic.id);
      const patient = await patientWithClinicalData(clinic.id);
      const user = await insertUser(connection.db);
      const access = await insertPatientAccess(
        connection.db,
        user.id,
        patient.id,
        { relationship, invitedByUserId: inviter.id },
      );
      return {
        clinic,
        patient,
        user,
        access,
        token: await signedIn(user.id),
      };
    }

    describe('GET /api/portal/patients/:patientId/progress', () => {
      it('returns only shareable consultation data, newest first', async () => {
        const { patient, token } = await grantedUser();

        const response = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );

        expect(response.status).toBe(200);
        const raw = await response.text();
        expect(raw).not.toMatch(/SECRET/);
        const body = portalProgressSchema.strict().parse(JSON.parse(raw));
        expect(body.patientId).toBe(patient.id);
        expect(body.consultations.map((row) => row.date)).toEqual([
          '2026-06-02',
          '2026-03-10',
        ]);
        for (const consultation of body.consultations) {
          expect(Object.keys(consultation).sort()).toEqual([
            'armCm',
            'date',
            'heightM',
            'hipCm',
            'id',
            'legCm',
            'waistCm',
            'weightKg',
          ]);
        }
      });

      it("answers 404 for another user's patient", async () => {
        const { token } = await grantedUser();
        const stranger = await grantedUser();

        const response = await request(
          `portal/patients/${stranger.patient.id}/progress`,
          token,
        );

        expect(response.status).toBe(404);
        expect(await response.text()).not.toMatch(/SECRET/);
      });

      it('answers 404 for an unknown patient id', async () => {
        const { token } = await grantedUser();

        const response = await request(
          `portal/patients/${UNKNOWN_ID}/progress`,
          token,
        );

        expect(response.status).toBe(404);
      });

      it('answers 400 for a malformed patient id', async () => {
        const { token } = await grantedUser();

        const response = await request(
          'portal/patients/not-a-uuid/progress',
          token,
        );

        expect(response.status).toBe(400);
      });

      it('answers 404 for a revoked grant while another grant stays active', async () => {
        const { user, patient, access, token } = await grantedUser();
        const other = await grantedUser();
        await insertPatientAccess(connection.db, user.id, other.patient.id);
        await connection.db
          .update(patientAccess)
          .set({ revokedAt: new Date() })
          .where(eq(patientAccess.id, access.id));

        const revoked = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );
        const active = await request(
          `portal/patients/${other.patient.id}/progress`,
          token,
        );

        expect(revoked.status).toBe(404);
        expect(active.status).toBe(200);
      });

      it('answers 403 once the only grant is revoked', async () => {
        const { patient, access, token } = await grantedUser();
        await connection.db
          .update(patientAccess)
          .set({ revokedAt: new Date() })
          .where(eq(patientAccess.id, access.id));

        const response = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );

        expect(response.status).toBe(403);
      });

      it('answers 404 for a soft-deleted patient while another grant stays active', async () => {
        const { user, patient, token } = await grantedUser();
        const other = await grantedUser();
        await insertPatientAccess(connection.db, user.id, other.patient.id);
        await connection.db
          .update(patients)
          .set({ deletedAt: new Date() })
          .where(eq(patients.id, patient.id));

        const response = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );

        expect(response.status).toBe(404);
      });

      it('records the last access of the grant', async () => {
        const { patient, access, token } = await grantedUser();

        await request(`portal/patients/${patient.id}/progress`, token);

        const [row] = await connection.db
          .select({ lastAccessedAt: patientAccess.lastAccessedAt })
          .from(patientAccess)
          .where(eq(patientAccess.id, access.id));
        expect(row.lastAccessedAt).toBeInstanceOf(Date);
      });

      it('answers 403 to a staff user without grants', async () => {
        const { token } = await staffUser();
        const { patient } = await grantedUser();

        const response = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );

        expect(response.status).toBe(403);
      });
    });

    describe('GET /api/portal/me', () => {
      it('lists one profile per active grant, across clinics', async () => {
        const { user, patient, clinic, token } = await grantedUser();
        const other = await grantedUser();
        await insertPatientAccess(connection.db, user.id, other.patient.id, {
          relationship: 'guardian',
        });

        const response = await request('portal/me', token);

        expect(response.status).toBe(200);
        const raw = await response.text();
        expect(raw).not.toMatch(/SECRET|0414-555/);
        expect(portalMeSchema.strict().parse(JSON.parse(raw))).toEqual({
          profiles: [
            {
              patientId: patient.id,
              firstName: 'Laura',
              lastName: 'Méndez',
              birthDate: patient.birthDate,
              relationship: 'self',
              clinicName: clinic.name,
              timeZone: 'America/Caracas',
              invitedByName: 'Carmen Rojas',
            },
            {
              patientId: other.patient.id,
              firstName: 'Laura',
              lastName: 'Méndez',
              birthDate: other.patient.birthDate,
              relationship: 'guardian',
              clinicName: other.clinic.name,
              timeZone: 'America/Caracas',
              invitedByName: null,
            },
          ],
        });
      });
    });

    describe('archived patient', () => {
      it('hides the profile while archived, keeps the grant and brings it back on restore', async () => {
        const { patient, token } = await grantedUser();
        await connection.db
          .update(patients)
          .set({ archivedAt: new Date() })
          .where(eq(patients.id, patient.id));

        const me = await request('portal/me', token);
        const progress = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );
        const authMe = authMeSchema.parse(
          await (await request('auth/me', token)).json(),
        );

        expect(me.status).toBe(403);
        expect(progress.status).toBe(403);
        expect(authMe.patientAccess).toEqual([]);
        expect(authMe.portalAccessEnded).toBe(true);

        await connection.db
          .update(patients)
          .set({ archivedAt: null })
          .where(eq(patients.id, patient.id));

        const restored = portalMeSchema.parse(
          await (await request('portal/me', token)).json(),
        );
        expect(restored.profiles).toMatchObject([{ patientId: patient.id }]);
      });

      it('answers 404 for an archived patient while another grant stays active', async () => {
        const { user, token } = await grantedUser();
        const other = await grantedUser();
        await insertPatientAccess(connection.db, user.id, other.patient.id);
        await connection.db
          .update(patients)
          .set({ archivedAt: new Date() })
          .where(eq(patients.id, other.patient.id));

        const response = await request(
          `portal/patients/${other.patient.id}/progress`,
          token,
        );

        expect(response.status).toBe(404);
      });
    });

    describe('clinic side', () => {
      it("lists the patient's active grants", async () => {
        const { clinic, patient, user, access } = await grantedUser();
        const owner = await insertUser(connection.db);
        await insertMembership(connection.db, owner.id, clinic.id);

        const response = await request(
          `clinic/patients/${patient.id}/portal-access`,
          await signedIn(owner.id),
        );

        expect(response.status).toBe(200);
        expect(portalAccessSchema.array().parse(await response.json())).toEqual(
          [
            {
              id: access.id,
              name: user.name,
              email: user.email,
              relationship: 'self',
              activeSince: access.createdAt.toISOString(),
              lastAccessedAt: null,
            },
          ],
        );
      });

      it("answers 404 for another clinic's patient", async () => {
        const { patient, access } = await grantedUser();
        const { token } = await staffUser();

        const list = await request(
          `clinic/patients/${patient.id}/portal-access`,
          token,
        );
        const revoke = await request(
          `clinic/patients/${patient.id}/portal-access/${access.id}/revoke`,
          token,
          { method: 'POST' },
        );

        expect(list.status).toBe(404);
        expect(revoke.status).toBe(404);
        const [row] = await connection.db
          .select({ revokedAt: patientAccess.revokedAt })
          .from(patientAccess)
          .where(eq(patientAccess.id, access.id));
        expect(row.revokedAt).toBeNull();
      });

      it('lets a nutritionist revoke, which ends portal access at once', async () => {
        const { clinic, patient, access, token } = await grantedUser();
        const nutritionist = await insertUser(connection.db);
        await insertMembership(connection.db, nutritionist.id, clinic.id, {
          role: 'nutritionist',
        });

        const revoke = await request(
          `clinic/patients/${patient.id}/portal-access/${access.id}/revoke`,
          await signedIn(nutritionist.id),
          { method: 'POST' },
        );
        const progress = await request(
          `portal/patients/${patient.id}/progress`,
          token,
        );

        expect(revoke.status).toBe(204);
        expect(progress.status).toBe(403);
      });

      it('forbids an assistant from revoking', async () => {
        const { clinic, patient, access } = await grantedUser();
        const assistant = await insertUser(connection.db);
        await insertMembership(connection.db, assistant.id, clinic.id, {
          role: 'assistant',
        });

        const response = await request(
          `clinic/patients/${patient.id}/portal-access/${access.id}/revoke`,
          await signedIn(assistant.id),
          { method: 'POST' },
        );

        expect(response.status).toBe(403);
      });

      it('answers 404 when revoking twice', async () => {
        const { clinic, patient, access } = await grantedUser();
        const owner = await insertUser(connection.db);
        await insertMembership(connection.db, owner.id, clinic.id);
        const token = await signedIn(owner.id);
        const path = `clinic/patients/${patient.id}/portal-access/${access.id}/revoke`;

        const first = await request(path, token, { method: 'POST' });
        const second = await request(path, token, { method: 'POST' });

        expect(first.status).toBe(204);
        expect(second.status).toBe(404);
      });

      it('rejects a revoke without the app origin (CSRF)', async () => {
        const { clinic, patient, access } = await grantedUser();
        const owner = await insertUser(connection.db);
        await insertMembership(connection.db, owner.id, clinic.id);

        const response = await request(
          `clinic/patients/${patient.id}/portal-access/${access.id}/revoke`,
          await signedIn(owner.id),
          { method: 'POST', headers: { origin: 'https://evil.example.com' } },
        );

        expect(response.status).toBe(403);
      });
    });
  });

  describe('GET /api/auth/me', () => {
    async function me(token: string) {
      const response = await request('auth/me', token);
      expect(response.status).toBe(200);
      return authMeSchema.strict().parse(await response.json());
    }

    /** Other users' clinics and patients, which must not show up. */
    async function strangers() {
      await staffUser();
      await portalUser();
    }

    it('answers 401 without a session', async () => {
      const response = await request('auth/me');

      expect(response.status).toBe(401);
      await expect(errorCode(response)).resolves.toBe('UNAUTHORIZED');
    });

    it('answers 401 after the session is revoked', async () => {
      const { token } = await staffUser();
      await sessions.revokeByToken(token);

      const response = await request('auth/me', token);

      expect(response.status).toBe(401);
    });

    it('returns the clinic of a staff user and no patients', async () => {
      await strangers();
      const { clinic, user, token } = await staffUser();

      await expect(me(token)).resolves.toEqual({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          emailVerified: false,
        },
        signInMethods: [],
        memberships: [
          {
            clinicId: clinic.id,
            clinicName: clinic.name,
            role: 'owner',
            timeZone: 'America/Caracas',
          },
        ],
        patientAccess: [],
        portalAccessEnded: false,
      });
    });

    it('lists how the user signs in', async () => {
      const user = await insertUser(connection.db, { passwordHash });

      await expect(me(await signedIn(user.id))).resolves.toMatchObject({
        signInMethods: ['password'],
      });
    });

    it('marks the portal access as ended once every grant is revoked', async () => {
      const { user, patient, token } = await portalUser();
      await connection.db
        .update(patientAccess)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(patientAccess.userId, user.id),
            eq(patientAccess.patientId, patient.id),
          ),
        );

      await expect(me(token)).resolves.toMatchObject({
        patientAccess: [],
        portalAccessEnded: true,
      });
    });

    it('does not mark a new account as having lost portal access', async () => {
      const user = await insertUser(connection.db);

      await expect(me(await signedIn(user.id))).resolves.toMatchObject({
        portalAccessEnded: false,
      });
    });

    it('returns the patients of a portal user and no clinics', async () => {
      await strangers();
      const { patient, token } = await portalUser();

      const body = await me(token);

      expect(body.memberships).toEqual([]);
      expect(body.patientAccess).toEqual([
        {
          patientId: patient.id,
          firstName: patient.firstName,
          lastName: patient.lastName,
          relationship: 'guardian',
        },
      ]);
    });

    it('returns both for a user who is staff and has patient access', async () => {
      const { clinic, user, token } = await staffUser();
      const other = await staffUser();
      const patient = await insertPatient(connection.db, other.clinic.id);
      await insertPatientAccess(connection.db, user.id, patient.id, {
        relationship: 'self',
      });

      const body = await me(token);

      expect(body.memberships.map((row) => row.clinicId)).toEqual([clinic.id]);
      expect(body.patientAccess.map((row) => row.patientId)).toEqual([
        patient.id,
      ]);
    });

    it('returns empty lists for a user with neither', async () => {
      await strangers();
      const user = await insertUser(connection.db);

      const body = await me(await signedIn(user.id));

      expect(body.memberships).toEqual([]);
      expect(body.patientAccess).toEqual([]);
    });

    it('omits a soft-deleted patient', async () => {
      const { patient, token } = await portalUser();
      await connection.db
        .update(patients)
        .set({ deletedAt: new Date() })
        .where(eq(patients.id, patient.id));

      await expect(me(token)).resolves.toMatchObject({ patientAccess: [] });
    });
  });

  describe('POST /api/auth/onboarding', () => {
    function onboarding(token?: string, clinicName = 'Consultorio Ana') {
      return request('auth/onboarding', token, {
        method: 'POST',
        body: JSON.stringify({ clinicName }),
      });
    }

    async function memberships(token: string) {
      const response = await request('auth/me', token);
      return authMeSchema.parse(await response.json()).memberships;
    }

    it('answers 401 without a session', async () => {
      const response = await onboarding();

      expect(response.status).toBe(401);
    });

    it('rejects a write from another origin', async () => {
      const user = await insertUser(connection.db);

      const response = await request(
        'auth/onboarding',
        await signedIn(user.id),
        {
          method: 'POST',
          headers: { origin: 'https://evil.example' },
          body: JSON.stringify({ clinicName: 'Consultorio Ana' }),
        },
      );

      expect(response.status).toBe(403);
    });

    it('rejects an empty clinic name', async () => {
      const user = await insertUser(connection.db);

      const response = await onboarding(await signedIn(user.id), '  ');

      expect(response.status).toBe(400);
    });

    it('creates the clinic with the user as owner', async () => {
      const user = await insertUser(connection.db);
      const token = await signedIn(user.id);

      const response = await onboarding(token, ' Consultorio Ana ');

      expect(response.status).toBe(204);
      await expect(memberships(token)).resolves.toEqual([
        expect.objectContaining({
          clinicName: 'Consultorio Ana',
          role: 'owner',
        }),
      ]);
    });

    it('rejects a second clinic', async () => {
      const user = await insertUser(connection.db);
      const token = await signedIn(user.id);
      await onboarding(token);

      const response = await onboarding(token);

      expect(response.status).toBe(409);
      await expect(errorCode(response)).resolves.toBe('CONFLICT');
      await expect(memberships(token)).resolves.toHaveLength(1);
    });

    it('rejects a user who already has a membership', async () => {
      const { token } = await staffUser();

      const response = await onboarding(token);

      expect(response.status).toBe(409);
      await expect(memberships(token)).resolves.toHaveLength(1);
    });

    it('rejects a user with portal access', async () => {
      const { token } = await portalUser();

      const response = await onboarding(token);

      expect(response.status).toBe(409);
      await expect(memberships(token)).resolves.toEqual([]);
    });

    it("gives no access to another clinic's patients", async () => {
      const { clinic } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db);
      const token = await signedIn(user.id);

      await onboarding(token);

      const response = await request(`clinic/patients/${patient.id}`, token);
      expect(response.status).toBe(404);
    });
  });

  describe('portal invitations', () => {
    const LINK_PREFIX = `${APP_ORIGIN}/invitacion/`;

    function invitationsPath(patientId: string) {
      return `clinic/patients/${patientId}/portal-invitations`;
    }

    function invite(
      token: string,
      patientId: string,
      email = 'laura@example.com',
      headers?: Record<string, string>,
    ) {
      return request(invitationsPath(patientId), token, {
        method: 'POST',
        body: JSON.stringify({ inviteeType: 'self', email }),
        headers,
      });
    }

    async function storedInvitations(patientId: string) {
      return connection.db
        .select()
        .from(portalInvitations)
        .where(eq(portalInvitations.patientId, patientId));
    }

    it('creates an invitation, returns the link once and stores only its hash', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);

      const response = await invite(token, patient.id, ' Laura@Example.com ');

      expect(response.status).toBe(201);
      const body = portalInvitationWithLinkSchema.parse(await response.json());
      expect(body.link.startsWith(LINK_PREFIX)).toBe(true);
      expect(body.invitation.invitedEmail).toBe('laura@example.com');
      const rawToken = body.link.slice(LINK_PREFIX.length);
      const [row] = await storedInvitations(patient.id);
      expect(row.tokenHash).toBe(hashOpaqueToken(rawToken));
      expect(row.tokenHash).not.toBe(rawToken);
    });

    it('never shows the link again when reading the pending invitation', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const created = portalInvitationWithLinkSchema.parse(
        await (await invite(token, patient.id)).json(),
      );

      const response = await request(invitationsPath(patient.id), token);

      expect(response.status).toBe(200);
      const text = await response.text();
      expect(JSON.parse(text)).toEqual({ invitation: created.invitation });
      expect(text).not.toContain(created.link.slice(LINK_PREFIX.length));
      expect(text).not.toContain('tokenHash');
    });

    it('refuses a second pending invitation for the same patient', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      await invite(token, patient.id);

      const response = await invite(token, patient.id, 'other@example.com');

      expect(response.status).toBe(409);
      await expect(errorCode(response)).resolves.toBe('INVITATION_PENDING');
    });

    it('refuses an email that already has access to the patient', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const granted = await insertUser(connection.db, {
        email: 'granted@example.com',
      });
      await insertPatientAccess(connection.db, granted.id, patient.id);

      const response = await invite(token, patient.id, 'granted@example.com');

      expect(response.status).toBe(409);
      await expect(errorCode(response)).resolves.toBe('ALREADY_HAS_ACCESS');
    });

    it('resends with a new link and cancels, freeing the patient for a new invitation', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const created = portalInvitationWithLinkSchema.parse(
        await (await invite(token, patient.id)).json(),
      );
      const id = created.invitation.id;

      const resent = await request(
        `${invitationsPath(patient.id)}/${id}/resend`,
        token,
        { method: 'POST' },
      );
      expect(resent.status).toBe(200);
      const resentBody = portalInvitationWithLinkSchema.parse(
        await resent.json(),
      );
      expect(resentBody.link).not.toBe(created.link);
      const [row] = await storedInvitations(patient.id);
      expect(row.tokenHash).toBe(
        hashOpaqueToken(resentBody.link.slice(LINK_PREFIX.length)),
      );

      const cancelled = await request(
        `${invitationsPath(patient.id)}/${id}/cancel`,
        token,
        { method: 'POST' },
      );
      expect(cancelled.status).toBe(204);
      await expect(
        (await request(invitationsPath(patient.id), token)).json(),
      ).resolves.toEqual({ invitation: null });
      expect((await invite(token, patient.id)).status).toBe(201);
    });

    it('refuses to invite to an archived patient and closes its link until a restore', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const created = portalInvitationWithLinkSchema.parse(
        await (await invite(token, patient.id)).json(),
      );
      const rawToken = created.link.slice(LINK_PREFIX.length);
      const lookup = async () =>
        (await request(`auth/portal-invitations/${rawToken}`)).json();

      await request(`clinic/patients/${patient.id}/archive`, token, {
        method: 'POST',
      });
      const refused = await invite(token, patient.id, 'other@example.com');
      const resent = await request(
        `${invitationsPath(patient.id)}/${created.invitation.id}/resend`,
        token,
        { method: 'POST' },
      );

      expect(refused.status).toBe(409);
      await expect(errorCode(refused)).resolves.toBe('PATIENT_ARCHIVED');
      expect(resent.status).toBe(409);
      await expect(lookup()).resolves.toEqual({
        state: 'invalid',
        invitation: null,
      });

      await request(`clinic/patients/${patient.id}/restore`, token, {
        method: 'POST',
      });
      await expect(lookup()).resolves.toMatchObject({ state: 'pending' });
    });

    it('lets an assistant read but not invite', async () => {
      const { clinic } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);
      const assistant = await insertUser(connection.db);
      await insertMembership(connection.db, assistant.id, clinic.id, {
        role: 'assistant',
      });
      const token = await signedIn(assistant.id);

      const read = await request(invitationsPath(patient.id), token);
      const created = await invite(token, patient.id);

      expect(read.status).toBe(200);
      expect(created.status).toBe(403);
      await expect(storedInvitations(patient.id)).resolves.toEqual([]);
    });

    it("answers another clinic's patient exactly as a missing one", async () => {
      const { token } = await staffUser();
      const other = await staffUser();
      const foreign = await insertPatient(connection.db, other.clinic.id);

      const foreignRead = await request(invitationsPath(foreign.id), token);
      const missingRead = await request(invitationsPath(UNKNOWN_ID), token);
      const foreignInvite = await invite(token, foreign.id);

      expect(foreignRead.status).toBe(404);
      expect(missingRead.status).toBe(404);
      await expect(errorCode(foreignRead)).resolves.toBe(
        await errorCode(missingRead),
      );
      expect(foreignInvite.status).toBe(404);
      await expect(storedInvitations(foreign.id)).resolves.toEqual([]);
    });

    it("cannot resend or cancel another clinic's invitation", async () => {
      const owner = await staffUser();
      const patient = await insertPatient(connection.db, owner.clinic.id);
      const created = portalInvitationWithLinkSchema.parse(
        await (await invite(owner.token, patient.id)).json(),
      );
      const intruder = await staffUser();
      const path = `${invitationsPath(patient.id)}/${created.invitation.id}`;

      const resent = await request(`${path}/resend`, intruder.token, {
        method: 'POST',
      });
      const cancelled = await request(`${path}/cancel`, intruder.token, {
        method: 'POST',
      });

      expect(resent.status).toBe(404);
      expect(cancelled.status).toBe(404);
      const [row] = await storedInvitations(patient.id);
      expect(row.cancelledAt).toBeNull();
      expect(row.tokenHash).toBe(
        hashOpaqueToken(created.link.slice(LINK_PREFIX.length)),
      );
    });

    it('rejects an invitation from another origin', async () => {
      const { clinic, token } = await staffUser();
      const patient = await insertPatient(connection.db, clinic.id);

      const response = await invite(token, patient.id, 'laura@example.com', {
        origin: 'https://evil.example',
      });

      expect(response.status).toBe(403);
      await expect(storedInvitations(patient.id)).resolves.toEqual([]);
    });
  });

  describe('auth cleanup job', () => {
    it('is scheduled at least once a day', () => {
      const job = app.get(SchedulerRegistry).getCronJob(AUTH_CLEANUP_JOB);

      expect(job.isActive).toBe(true);
      expect(job.nextDate().diffNow('hours').hours).toBeLessThanOrEqual(24);
    });

    it('deletes expired sessions when it fires and keeps active ones', async () => {
      const user = await insertUser(connection.db);
      const token = await signedIn(user.id);
      const expired = await insertSession(connection.db, user.id, {
        expiresAt: new Date(Date.now() - 1000),
        lastUsedAt: new Date(),
      });
      const remaining = () =>
        connection.db
          .select({ id: sessionsTable.id })
          .from(sessionsTable)
          .where(eq(sessionsTable.id, expired.id));

      await app
        .get(SchedulerRegistry)
        .getCronJob(AUTH_CLEANUP_JOB)
        .fireOnTick();

      await vi.waitFor(async () => {
        await expect(remaining()).resolves.toEqual([]);
      });
      await expect(sessions.validate(token)).resolves.not.toBeNull();
    });
  });
});
