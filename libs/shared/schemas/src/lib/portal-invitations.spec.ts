import {
  createPortalInvitationSchema,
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
