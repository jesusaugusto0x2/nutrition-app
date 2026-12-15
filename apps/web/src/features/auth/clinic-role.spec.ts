import type { AuthMe, MembershipRole } from '@nutri/schemas';
import { canManagePatients } from './clinic-role';

function me(role: MembershipRole): AuthMe {
  return {
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'ana@example.com',
      name: 'Ana',
      emailVerified: true,
    },
    signInMethods: ['password'],
    memberships: [
      {
        clinicId: '00000000-0000-4000-8000-000000000002',
        clinicName: 'Consultorio',
        role,
        timeZone: 'America/Caracas',
      },
    ],
    patientAccess: [],
    portalAccessEnded: false,
  };
}

describe('canManagePatients', () => {
  it('lets owners and nutritionists manage, not assistants', () => {
    expect(canManagePatients(me('owner'))).toBe(true);
    expect(canManagePatients(me('nutritionist'))).toBe(true);
    expect(canManagePatients(me('assistant'))).toBe(false);
    expect(canManagePatients(null)).toBe(false);
  });
});
