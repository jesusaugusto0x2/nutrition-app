import type { Database } from '../client';
import {
  authAccounts,
  authTokens,
  clinics,
  consultations,
  memberships,
  patientAccess,
  patientNotes,
  patients,
  sessions,
  users,
} from '../schema';

// Minimal fictional records for repository tests. Test-only.

export async function insertClinic(
  db: Database,
  name = 'Test clinic',
  timeZone?: string,
) {
  const [clinic] = await db
    .insert(clinics)
    .values({ name, timeZone })
    .returning();
  return clinic;
}

let userCount = 0;

export async function insertUser(
  db: Database,
  overrides: Partial<typeof users.$inferInsert> = {},
) {
  userCount += 1;
  const [user] = await db
    .insert(users)
    .values({
      email: `user${userCount}@example.com`,
      name: 'Test User',
      ...overrides,
    })
    .returning();
  return user;
}

export async function insertMembership(
  db: Database,
  userId: string,
  clinicId: string,
  overrides: Partial<typeof memberships.$inferInsert> = {},
) {
  const [membership] = await db
    .insert(memberships)
    .values({ userId, clinicId, role: 'owner', ...overrides })
    .returning();
  return membership;
}

export async function insertPatient(
  db: Database,
  clinicId: string,
  overrides: Partial<typeof patients.$inferInsert> = {},
) {
  const [patient] = await db
    .insert(patients)
    .values({
      clinicId,
      firstName: 'Test',
      lastName: 'Patient',
      birthDate: '1990-01-01',
      sex: 'female',
      ...overrides,
    })
    .returning();
  return patient;
}

export async function insertPatientAccess(
  db: Database,
  userId: string,
  patientId: string,
  overrides: Partial<typeof patientAccess.$inferInsert> = {},
) {
  const [access] = await db
    .insert(patientAccess)
    .values({ userId, patientId, relationship: 'guardian', ...overrides })
    .returning();
  return access;
}

export async function insertConsultation(
  db: Database,
  clinicId: string,
  patientId: string,
  overrides: Partial<typeof consultations.$inferInsert> = {},
) {
  const [consultation] = await db
    .insert(consultations)
    .values({
      clinicId,
      patientId,
      date: '2026-01-15',
      weightKg: 70,
      ...overrides,
    })
    .returning();
  return consultation;
}

export async function insertNote(
  db: Database,
  clinicId: string,
  patientId: string,
  createdBy: string,
  overrides: Partial<typeof patientNotes.$inferInsert> = {},
) {
  const [note] = await db
    .insert(patientNotes)
    .values({
      clinicId,
      patientId,
      createdBy,
      body: 'Test note',
      ...overrides,
    })
    .returning();
  return note;
}

let sessionCount = 0;

// `tokenHash` is a placeholder unless the test passes a real hash.
export async function insertSession(
  db: Database,
  userId: string,
  overrides: Partial<typeof sessions.$inferInsert> = {},
) {
  sessionCount += 1;
  const [session] = await db
    .insert(sessions)
    .values({
      userId,
      tokenHash: `test-token-hash-${sessionCount}`,
      expiresAt: new Date('2026-02-01T00:00:00.000Z'),
      lastUsedAt: new Date('2026-01-01T00:00:00.000Z'),
      ...overrides,
    })
    .returning();
  return session;
}

export async function insertAuthAccount(
  db: Database,
  userId: string,
  providerAccountId: string,
) {
  const [account] = await db
    .insert(authAccounts)
    .values({ userId, provider: 'google', providerAccountId })
    .returning();
  return account;
}

let authTokenCount = 0;

// `tokenHash` is a placeholder unless the test passes a real hash.
export async function insertAuthToken(
  db: Database,
  userId: string,
  overrides: Partial<typeof authTokens.$inferInsert> = {},
) {
  authTokenCount += 1;
  const [token] = await db
    .insert(authTokens)
    .values({
      userId,
      purpose: 'password_reset',
      tokenHash: `test-auth-token-hash-${authTokenCount}`,
      expiresAt: new Date('2026-02-01T00:00:00.000Z'),
      ...overrides,
    })
    .returning();
  return token;
}
