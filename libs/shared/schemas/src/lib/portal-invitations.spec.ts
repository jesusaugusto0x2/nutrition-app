import {
  acceptPortalInvitationWithPasswordSchema,
  createPortalInvitationSchema,
  portalInvitationLookupSchema,
  portalInvitationSchema,
} from './portal-invitations.js';

describe('createPortalInvitationSchema', () => {
  it('normalizes the invited email', () => {
    expect(
      createPortalInvitationSchema.parse({
        inviteeType: 'guardian',
        email: '  Ana.Rojas@Example.COM ',
      }),
    ).toEqual({ inviteeType: 'guardian', email: 'ana.rojas@example.com' });
  });

  it('rejects an invitee type other than self or guardian', () => {
    expect(
      createPortalInvitationSchema.safeParse({
        inviteeType: 'assistant',
        email: 'ana@example.com',
      }).success,
    ).toBe(false);
  });

  it('rejects an invalid email', () => {
    expect(
      createPortalInvitationSchema.safeParse({
        inviteeType: 'self',
        email: 'not-an-email',
      }).success,
    ).toBe(false);
  });
});

describe('portalInvitationSchema', () => {
  it('drops fields that must never leave the API', () => {
    const parsed = portalInvitationSchema.parse({
      id: '00000000-0000-4000-8000-000000000001',
      inviteeType: 'self',
      invitedEmail: 'ana@example.com',
      sentAt: '2026-12-01T10:00:00.000Z',
      expiresAt: '2026-12-08T10:00:00.000Z',
      tokenHash: 'secret-hash',
      clinicId: '00000000-0000-4000-8000-000000000002',
    });

    expect(parsed).not.toHaveProperty('tokenHash');
    expect(parsed).not.toHaveProperty('clinicId');
  });
});

describe('portalInvitationLookupSchema', () => {
  it('keeps only the preview fields of a pending invitation', () => {
    const parsed = portalInvitationLookupSchema.parse({
      state: 'pending',
      invitation: {
        inviterName: 'Carmen Rojas',
        clinicName: 'Nutrición Rojas',
        patientFirstName: 'Laura',
        inviteeType: 'self',
        invitedEmail: 'laura@example.com',
        expiresAt: '2026-12-08T10:00:00.000Z',
        tokenHash: 'secret-hash',
        patientId: '00000000-0000-4000-8000-000000000003',
        hasAccount: true,
      },
    });

    expect(parsed).toEqual({
      state: 'pending',
      invitation: {
        inviterName: 'Carmen Rojas',
        clinicName: 'Nutrición Rojas',
        patientFirstName: 'Laura',
        inviteeType: 'self',
        invitedEmail: 'laura@example.com',
        expiresAt: '2026-12-08T10:00:00.000Z',
      },
    });
  });

  it('carries no invitation for a closed link', () => {
    expect(
      portalInvitationLookupSchema.parse({
        state: 'expired',
        invitation: null,
      }),
    ).toEqual({ state: 'expired', invitation: null });
  });

  it('rejects an unknown state', () => {
    expect(
      portalInvitationLookupSchema.safeParse({ state: 'cancelled' }).success,
    ).toBe(false);
  });
});

describe('acceptPortalInvitationWithPasswordSchema', () => {
  it('requires a password of at least 15 characters', () => {
    expect(
      acceptPortalInvitationWithPasswordSchema.safeParse({
        name: 'Laura',
        password: 'short-pass',
      }).success,
    ).toBe(false);
  });

  it('trims the name and ignores an email from the client', () => {
    expect(
      acceptPortalInvitationWithPasswordSchema.parse({
        name: '  Laura Méndez ',
        password: 'a long enough passphrase',
        email: 'other@example.com',
      }),
    ).toEqual({ name: 'Laura Méndez', password: 'a long enough passphrase' });
  });
});
