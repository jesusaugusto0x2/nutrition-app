import { eq } from 'drizzle-orm';
import type { DatabaseConnection } from '../../database/client';
import { portalInvitations } from '../../database/schema';
import {
  insertClinic,
  insertPatient,
  insertPatientAccess,
  insertUser,
} from '../../database/testing/fixtures';
import { createTestDatabase } from '../../database/testing/test-database';
import {
  type NewPortalInvitation,
  PortalInvitationsRepository,
} from './portal-invitations.repository';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const IN_A_WEEK = new Date('2026-12-12T12:00:00.000Z');
const YESTERDAY = new Date('2026-12-04T12:00:00.000Z');

let hashCount = 0;

describe('PortalInvitationsRepository', () => {
  let connection: DatabaseConnection;
  let repository: PortalInvitationsRepository;

  beforeAll(async () => {
    connection = await createTestDatabase();
    repository = new PortalInvitationsRepository(connection.db);
  });

  afterAll(async () => {
    await connection.close();
  });

  async function setUp() {
    const clinic = await insertClinic(connection.db);
    const patient = await insertPatient(connection.db, clinic.id);
    const inviter = await insertUser(connection.db);
    return { clinic, patient, inviter };
  }

  function newInvitation(
    patientId: string,
    createdByUserId: string,
    overrides: Partial<NewPortalInvitation> = {},
  ): NewPortalInvitation {
    hashCount += 1;
    return {
      patientId,
      createdByUserId,
      invitedEmail: 'ana@example.com',
      inviteeType: 'self',
      tokenHash: `test-invitation-hash-${hashCount}`,
      sentAt: NOW,
      expiresAt: IN_A_WEEK,
      ...overrides,
    };
  }

  it('creates an invitation and finds it as pending', async () => {
    const { clinic, patient, inviter } = await setUp();

    const created = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id),
    );

    expect(created).toMatchObject({
      clinicId: clinic.id,
      patientId: patient.id,
      invitedEmail: 'ana@example.com',
      inviteeType: 'self',
    });
    await expect(
      repository.findPending(clinic.id, patient.id, NOW),
    ).resolves.toMatchObject({ id: created?.id });
  });

  it('refuses a second open invitation for the same patient', async () => {
    const { clinic, patient, inviter } = await setUp();
    await repository.create(clinic.id, newInvitation(patient.id, inviter.id));

    await expect(
      repository.create(clinic.id, newInvitation(patient.id, inviter.id)),
    ).resolves.toBeNull();
  });

  it('does not treat an expired invitation as pending', async () => {
    const { clinic, patient, inviter } = await setUp();
    await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id, { expiresAt: YESTERDAY }),
    );

    await expect(
      repository.findPending(clinic.id, patient.id, NOW),
    ).resolves.toBeNull();
  });

  it('closes an expired invitation so a new one can be created', async () => {
    const { clinic, patient, inviter } = await setUp();
    const expired = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id, { expiresAt: YESTERDAY }),
    );

    await repository.closeExpired(clinic.id, patient.id, NOW);
    const created = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id),
    );

    expect(created).not.toBeNull();
    const [closed] = await connection.db
      .select()
      .from(portalInvitations)
      .where(eq(portalInvitations.id, expired?.id ?? ''));
    expect(closed.cancelledAt).toEqual(NOW);
  });

  it('does not close an invitation that is still pending', async () => {
    const { clinic, patient, inviter } = await setUp();
    const created = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id),
    );

    await repository.closeExpired(clinic.id, patient.id, NOW);

    await expect(
      repository.findPending(clinic.id, patient.id, NOW),
    ).resolves.toMatchObject({ id: created?.id });
  });

  it('replaces the token of a pending invitation', async () => {
    const { clinic, patient, inviter } = await setUp();
    const created = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id),
    );
    const resentAt = new Date('2026-12-06T09:00:00.000Z');
    const newExpiry = new Date('2026-12-13T09:00:00.000Z');

    const updated = await repository.replaceToken(
      clinic.id,
      patient.id,
      created?.id ?? '',
      { tokenHash: 'replaced-hash', sentAt: resentAt, expiresAt: newExpiry },
      resentAt,
    );

    expect(updated).toMatchObject({
      tokenHash: 'replaced-hash',
      sentAt: resentAt,
      expiresAt: newExpiry,
    });
    const rows = await connection.db
      .select()
      .from(portalInvitations)
      .where(eq(portalInvitations.tokenHash, created?.tokenHash ?? ''));
    expect(rows).toEqual([]);
  });

  it('does not resend an expired or cancelled invitation', async () => {
    const { clinic, patient, inviter } = await setUp();
    const expired = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id, { expiresAt: YESTERDAY }),
    );

    await expect(
      repository.replaceToken(
        clinic.id,
        patient.id,
        expired?.id ?? '',
        { tokenHash: 'x', sentAt: NOW, expiresAt: IN_A_WEEK },
        NOW,
      ),
    ).resolves.toBeNull();
  });

  it('cancels a pending invitation once', async () => {
    const { clinic, patient, inviter } = await setUp();
    const created = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id),
    );

    await expect(
      repository.cancel(clinic.id, patient.id, created?.id ?? '', NOW),
    ).resolves.toBe(true);
    await expect(
      repository.cancel(clinic.id, patient.id, created?.id ?? '', NOW),
    ).resolves.toBe(false);
    await expect(
      repository.findPending(clinic.id, patient.id, NOW),
    ).resolves.toBeNull();
  });

  it('allows a new invitation after a cancellation', async () => {
    const { clinic, patient, inviter } = await setUp();
    const created = await repository.create(
      clinic.id,
      newInvitation(patient.id, inviter.id),
    );
    await repository.cancel(clinic.id, patient.id, created?.id ?? '', NOW);

    await expect(
      repository.create(clinic.id, newInvitation(patient.id, inviter.id)),
    ).resolves.not.toBeNull();
  });

  it('rejects an invitation whose patient belongs to another clinic', async () => {
    const { patient, inviter } = await setUp();
    const otherClinic = await insertClinic(connection.db);

    await expect(
      repository.create(otherClinic.id, newInvitation(patient.id, inviter.id)),
    ).rejects.toThrow();
  });

  describe('clinic isolation', () => {
    it("cannot read another clinic's pending invitation", async () => {
      const { clinic, patient, inviter } = await setUp();
      await repository.create(clinic.id, newInvitation(patient.id, inviter.id));
      const otherClinic = await insertClinic(connection.db);

      await expect(
        repository.findPending(otherClinic.id, patient.id, NOW),
      ).resolves.toBeNull();
    });

    it("cannot resend another clinic's invitation", async () => {
      const { clinic, patient, inviter } = await setUp();
      const created = await repository.create(
        clinic.id,
        newInvitation(patient.id, inviter.id),
      );
      const otherClinic = await insertClinic(connection.db);

      await expect(
        repository.replaceToken(
          otherClinic.id,
          patient.id,
          created?.id ?? '',
          { tokenHash: 'stolen', sentAt: NOW, expiresAt: IN_A_WEEK },
          NOW,
        ),
      ).resolves.toBeNull();
    });

    it("cannot cancel another clinic's invitation", async () => {
      const { clinic, patient, inviter } = await setUp();
      const created = await repository.create(
        clinic.id,
        newInvitation(patient.id, inviter.id),
      );
      const otherClinic = await insertClinic(connection.db);

      await expect(
        repository.cancel(otherClinic.id, patient.id, created?.id ?? '', NOW),
      ).resolves.toBe(false);
      await expect(
        repository.findPending(clinic.id, patient.id, NOW),
      ).resolves.not.toBeNull();
    });

    it("does not close another clinic's expired invitation", async () => {
      const { clinic, patient, inviter } = await setUp();
      await repository.create(
        clinic.id,
        newInvitation(patient.id, inviter.id, { expiresAt: YESTERDAY }),
      );
      const otherClinic = await insertClinic(connection.db);

      await repository.closeExpired(otherClinic.id, patient.id, NOW);

      const rows = await connection.db
        .select()
        .from(portalInvitations)
        .where(eq(portalInvitations.patientId, patient.id));
      expect(rows[0].cancelledAt).toBeNull();
    });
  });

  describe('findByTokenHash', () => {
    it('finds the invitation with its inviter, clinic and patient names', async () => {
      const clinic = await insertClinic(connection.db, 'Nutrición Rojas');
      const patient = await insertPatient(connection.db, clinic.id, {
        firstName: 'Laura',
      });
      const inviter = await insertUser(connection.db, {
        name: 'Carmen Rojas',
      });
      const invitation = newInvitation(patient.id, inviter.id);
      const created = await repository.create(clinic.id, invitation);

      await expect(
        repository.findByTokenHash(invitation.tokenHash),
      ).resolves.toEqual({
        id: created?.id,
        patientId: patient.id,
        clinicId: clinic.id,
        invitedEmail: 'ana@example.com',
        inviteeType: 'self',
        expiresAt: IN_A_WEEK,
        acceptedAt: null,
        cancelledAt: null,
        createdByUserId: inviter.id,
        inviterName: 'Carmen Rojas',
        clinicName: 'Nutrición Rojas',
        patientFirstName: 'Laura',
        patientDeleted: false,
        patientArchived: false,
      });
    });

    it('returns null for an unknown token hash', async () => {
      await expect(
        repository.findByTokenHash('no-such-hash'),
      ).resolves.toBeNull();
    });

    it('reports a soft-deleted patient', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        deletedAt: YESTERDAY,
      });
      const inviter = await insertUser(connection.db);
      const invitation = newInvitation(patient.id, inviter.id);
      await repository.create(clinic.id, invitation);

      const found = await repository.findByTokenHash(invitation.tokenHash);
      expect(found?.patientDeleted).toBe(true);
    });

    it('reports an archived patient', async () => {
      const clinic = await insertClinic(connection.db);
      const patient = await insertPatient(connection.db, clinic.id, {
        archivedAt: YESTERDAY,
      });
      const inviter = await insertUser(connection.db);
      const invitation = newInvitation(patient.id, inviter.id);
      await repository.create(clinic.id, invitation);

      const found = await repository.findByTokenHash(invitation.tokenHash);
      expect(found).toMatchObject({
        patientDeleted: false,
        patientArchived: true,
      });
    });

    it('also works inside a transaction, locking the row', async () => {
      const { clinic, patient, inviter } = await setUp();
      const invitation = newInvitation(patient.id, inviter.id);
      await repository.create(clinic.id, invitation);

      const found = await connection.db.transaction((tx) =>
        repository.findByTokenHash(invitation.tokenHash, tx),
      );
      expect(found?.patientId).toBe(patient.id);
    });
  });

  describe('markAccepted', () => {
    it('accepts a pending invitation once', async () => {
      const { clinic, patient, inviter } = await setUp();
      const created = await repository.create(
        clinic.id,
        newInvitation(patient.id, inviter.id),
      );
      const id = created?.id ?? '';

      await expect(
        connection.db.transaction((tx) => repository.markAccepted(id, NOW, tx)),
      ).resolves.toBe(true);
      await expect(
        connection.db.transaction((tx) => repository.markAccepted(id, NOW, tx)),
      ).resolves.toBe(false);
    });

    it('does not accept an expired invitation', async () => {
      const { clinic, patient, inviter } = await setUp();
      const created = await repository.create(
        clinic.id,
        newInvitation(patient.id, inviter.id, { expiresAt: YESTERDAY }),
      );

      await expect(
        connection.db.transaction((tx) =>
          repository.markAccepted(created?.id ?? '', NOW, tx),
        ),
      ).resolves.toBe(false);
    });

    it('does not accept a cancelled invitation', async () => {
      const { clinic, patient, inviter } = await setUp();
      const created = await repository.create(
        clinic.id,
        newInvitation(patient.id, inviter.id),
      );
      await repository.cancel(clinic.id, patient.id, created?.id ?? '', NOW);

      await expect(
        connection.db.transaction((tx) =>
          repository.markAccepted(created?.id ?? '', NOW, tx),
        ),
      ).resolves.toBe(false);
    });
  });

  describe('hasAccess', () => {
    it('is true when the email already has a grant to the patient', async () => {
      const { clinic, patient } = await setUp();
      const user = await insertUser(connection.db, {
        email: 'granted@example.com',
      });
      await insertPatientAccess(connection.db, user.id, patient.id);

      await expect(
        repository.hasAccess(clinic.id, patient.id, 'granted@example.com'),
      ).resolves.toBe(true);
    });

    it('is false for a revoked grant, so that person can be invited again', async () => {
      const { clinic, patient } = await setUp();
      const user = await insertUser(connection.db, {
        email: 'revoked@example.com',
      });
      await insertPatientAccess(connection.db, user.id, patient.id, {
        revokedAt: new Date('2026-11-01T00:00:00.000Z'),
      });

      await expect(
        repository.hasAccess(clinic.id, patient.id, 'revoked@example.com'),
      ).resolves.toBe(false);
    });

    it('is false for a grant to another patient', async () => {
      const { clinic, patient } = await setUp();
      const otherPatient = await insertPatient(connection.db, clinic.id);
      const user = await insertUser(connection.db, {
        email: 'sibling@example.com',
      });
      await insertPatientAccess(connection.db, user.id, otherPatient.id);

      await expect(
        repository.hasAccess(clinic.id, patient.id, 'sibling@example.com'),
      ).resolves.toBe(false);
    });

    it("says nothing about another clinic's patient", async () => {
      const { patient } = await setUp();
      const user = await insertUser(connection.db, {
        email: 'elsewhere@example.com',
      });
      await insertPatientAccess(connection.db, user.id, patient.id);
      const otherClinic = await insertClinic(connection.db);

      await expect(
        repository.hasAccess(
          otherClinic.id,
          patient.id,
          'elsewhere@example.com',
        ),
      ).resolves.toBe(false);
    });
  });
});
